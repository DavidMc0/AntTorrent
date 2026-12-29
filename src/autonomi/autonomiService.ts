/**
 * Autonomi operations, as consumed by the frontend.
 *
 * It lives in `src/autonomi/` rather than `src/services/` deliberately:
 * `src/autonomi/` is the Tauri-bridge boundary. `src/services/` stays
 * qBittorrent territory.
 *
 * **AntTorrent only publishes; it has no private upload** (owner decision,
 * 2026-09-27). Storing a torrent on Autonomi exists so *other people* can
 * fetch it when the swarm dies, which a private upload cannot do. Do not add
 * a private variant or a `public` flag without revisiting that decision — see
 * §3.5 of the spec.
 *
 * Publishing is two steps, so the user sees the cost before paying:
 *  1. `preparePublish` — Rust lays the torrent out as a hybrid manifest
 *     (spec §4.1: files ≥ 128 MiB on their own, the rest in one tar bundle
 *     together with the torrent's tracker-less metadata, §6.0 R1), encrypts
 *     and quotes every part, the manifest and the beacons, and parks them.
 *     Nothing is paid.
 *  2. `completePublish` — the wallet pays, then Rust stores the parts, then
 *     the manifest, then the beacon, each only after the one before.
 *
 * The torrent's file list and exported `.torrent` come from the caller: this
 * module never talks to qBittorrent (the `src/autonomi/` boundary).
 *
 * Inside Tauri these call `publish_ops.rs`. In a plain browser (the
 * VueTorrent demo, no Tauri bridge) they fall back to stubs, so the UI can
 * still be exercised end-to-end without a network or a wallet.
 */
import type { TorrentFile } from '@/types/qbit/models'
import { Torrent } from '@/types/vuetorrent'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { formatUnits } from 'viem'
import {
  confirmMerklePayment,
  confirmQuoteBatch,
  errorText,
  MAX_PAYMENTS_PER_BATCH,
  merkleWorstCaseAtto,
  payForMerkleTree,
  PaymentUnknownError,
  payQuoteBatch,
  quoteTotalAtto,
  RawPayment,
  SerializedPoolCommitment
} from './payment'
import { getWagmiConfig } from './wallet'

/** One part of a publish (`EntrySummary` in publish_ops.rs). */
interface RawEntry {
  path: string
  size: number
  kind: 'file' | 'bundle'
  files: number
  payment_mode: 'wave-batch' | 'merkle'
  chunks: number
}

/** What `prepare_publish` returns (`PublishQuote` in publish_ops.rs). */
interface RawQuote {
  publish_id: string
  payment_mode: 'wave-batch' | 'merkle'
  /** Every wave-batch payment: parts, manifest and beacons. */
  wave_payments: RawPayment[]
  /** Every Merkle batch, in the order `confirm_publish` wants winners. */
  merkle_batches: { depth: number; pool_commitments: SerializedPoolCommitment[]; timestamp: number }[]
  wave_total_atto: string
  /** The manifest's address: the torrent's published address. */
  address: string
  /** One beacon per infohash the torrent has: v1, then v2. */
  beacon_addresses: string[]
  /** Chunks of the entries and the manifest; beacons are not counted. */
  total_chunks: number
  already_stored: number
  /** Size of the tracker-less metadata stored in the bundle. */
  metadata_bytes: number
  is_folder: boolean
  entries: RawEntry[]
  paths_version: string
  /** Wave-batch chunks this publish may hold in memory, and how many it uses. */
  wave_budget_chunks: number
  wave_budget_used: number
}

/** A completed publish (`PublishResult` in publish_ops.rs). */
interface RawResult {
  address: string
  beacon_addresses: string[]
  /** Beacons stored by this publish; the rest already existed. */
  beacons_stored: number
  chunks_stored: number
  total_chunks: number
}

export interface PublishQuote {
  id: string
  /** Cost in ANT. For a Merkle publish this is an upper bound. */
  costAnt: number
  costIsUpperBound: boolean
  /** Wallet confirmations the payment needs (excluding a possible token approval). */
  payments: number
  isFolder: boolean
  /** The public address the content will have. */
  address: string
  raw: RawQuote | null
}

/** What `confirm_publish` / `resume_publish` return (`ConfirmOutcome`). */
type RawConfirm = ({ state: 'complete' } & RawResult) | { state: 'stalled'; publish_id: string; message: string }

/**
 * Paid, but not everything stored yet. The backend keeps the payment
 * material for this session: `resumePublish(publishId)` finishes the job at
 * no extra cost. Quitting the app abandons it.
 */
export class PublishStalledError extends Error {
  constructor(
    readonly publishId: string,
    /** What was paid, carried so a resume can record it. */
    readonly costAnt: number,
    message: string
  ) {
    super(message)
    this.name = 'PublishStalledError'
  }
}

/**
 * Why a started payment is unfinished:
 *  - `partial`: some of it is paid, and the rest certainly is not. Continuing
 *    pays only the rest.
 *  - `unknown`: a transaction was sent and its outcome is not known yet.
 *    Continuing checks it again before paying anything.
 *  - `unconfirmable`: the wallet never said whether it sent a transaction, so
 *    there is nothing to check, and paying again might pay twice.
 */
export type PaymentHold = 'partial' | 'unknown' | 'unconfirmable'

/**
 * A payment stopped after ANT was, or may have been, spent. The prepared
 * publish and what is known of each payment are kept for this session. Unless
 * the hold is `unconfirmable`, `completePublish(quote)` continues it.
 */
export class PaymentIncompleteError extends Error {
  constructor(
    readonly quote: PublishQuote,
    readonly hold: PaymentHold,
    message: string
  ) {
    super(message)
    this.name = 'PaymentIncompleteError'
  }
}

export interface PublishOutcome {
  address: string
  /** ANT actually paid. */
  costAnt: number
}

// ── Stubs (browser demo only) ──

const STUB_PREPARE_DELAY_MS = 500
const STUB_PUBLISH_DELAY_MS = 2000
const STUB_QUOTE_ANT = 0.05

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/** 64 random hex characters, shaped like a real address but derived from nothing. */
function fakeAddress(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

// ── Helpers ──

const toAnt = (atto: bigint) => Number(formatUnits(atto, 18))

/** Base64 of raw bytes, in slices so a large `.torrent` cannot overflow the call stack. */
function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/** Upper bound for a Merkle publish: each batch's worst case, summed. */
function merkleUpperBoundAtto(batches: RawQuote['merkle_batches']): bigint {
  return batches.reduce((total, batch) => total + merkleWorstCaseAtto(batch.depth, batch.pool_commitments), 0n)
}

// ── Payment ledger ──

/** One payment transaction of a publish, and what is known of it. */
interface PaymentStep {
  status: 'unpaid' | 'paid' | 'unknown'
  /** The transaction to check while `unknown`. Null if the wallet never gave one. */
  txHash: `0x${string}` | null
  paidAtto: bigint
  /** Pay it. Throws as `PaymentUnknownError` describes. */
  pay: () => Promise<bigint>
  /** Check a transaction already sent. Throws likewise, and never pays. */
  check: (txHash: `0x${string}`) => Promise<bigint>
}

interface PaymentLedger {
  /** Every Merkle batch in quote order, then the wave payments in batches. */
  steps: PaymentStep[]
  /** What `confirm_publish` wants, filled in as steps are paid. */
  txHashes: Record<string, string>
  winnerPoolHashes: (string | null)[]
}

/**
 * Publishes whose payment has started, by publish id. An entry goes only when
 * the backend takes over with everything paid, or when it is certain that
 * nothing was paid.
 */
const ledgers = new Map<string, PaymentLedger>()

function createLedger(raw: RawQuote): PaymentLedger {
  const ledger: PaymentLedger = { steps: [], txHashes: {}, winnerPoolHashes: raw.merkle_batches.map(() => null) }
  const unpaid = { status: 'unpaid', txHash: null, paidAtto: 0n } as const

  raw.merkle_batches.forEach((batch, i) => {
    const record = (result: { winnerPoolHash: string; totalPaid: bigint }) => {
      ledger.winnerPoolHashes[i] = result.winnerPoolHash
      return result.totalPaid
    }
    ledger.steps.push({
      ...unpaid,
      pay: async () => record(await payForMerkleTree(getWagmiConfig(), batch.depth, batch.pool_commitments, BigInt(batch.timestamp))),
      check: async txHash => record(await confirmMerklePayment(getWagmiConfig(), txHash))
    })
  })

  for (let i = 0; i < raw.wave_payments.length; i += MAX_PAYMENTS_PER_BATCH) {
    const batch = raw.wave_payments.slice(i, i + MAX_PAYMENTS_PER_BATCH)
    const record = (result: { txHash: string; totalPaid: bigint }) => {
      for (const [quoteHash] of batch) ledger.txHashes[quoteHash] = result.txHash
      return result.totalPaid
    }
    // Later batches are never paid before earlier ones, so this and everything
    // after it is what the allowance still has to cover.
    const allowance = quoteTotalAtto(raw.wave_payments.slice(i))
    ledger.steps.push({
      ...unpaid,
      pay: async () => record(await payQuoteBatch(getWagmiConfig(), batch, allowance)),
      check: async txHash => record(await confirmQuoteBatch(getWagmiConfig(), batch, txHash))
    })
  }
  return ledger
}

/** Run a step's payment or check, and record what it proves. */
async function settleStep(step: PaymentStep, attempt: () => Promise<bigint>) {
  try {
    step.paidAtto = await attempt()
    step.status = 'paid'
  } catch (error) {
    const isUnknown = error instanceof PaymentUnknownError
    step.status = isUnknown ? 'unknown' : 'unpaid'
    step.txHash = isUnknown ? error.txHash : null
    throw error
  }
}

/** Pay whatever `ledger` does not show as paid. Stops at the first problem. */
async function payOutstanding(ledger: PaymentLedger) {
  // Settle what was already sent before asking the wallet for anything else.
  for (const step of ledger.steps.filter(s => s.status === 'unknown')) {
    const { txHash } = step
    if (!txHash) throw new PaymentUnknownError(null, new Error('check your wallet'))
    await settleStep(step, () => step.check(txHash)).catch(error => {
      // Otherwise it certainly failed, so it is simply unpaid again.
      if (error instanceof PaymentUnknownError) throw error
    })
  }
  for (const step of ledger.steps.filter(s => s.status === 'unpaid')) await settleStep(step, step.pay)
}

function holdOf(ledger: PaymentLedger): PaymentHold | null {
  const unknown = ledger.steps.filter(s => s.status === 'unknown')
  if (unknown.some(s => !s.txHash)) return 'unconfirmable'
  if (unknown.length > 0) return 'unknown'
  return ledger.steps.some(s => s.status === 'paid') ? 'partial' : null
}

// ── API ──

/**
 * Step 1: quote a publish. Returns the cost to show before the user
 * confirms. Throws if Autonomi is unreachable, a file is missing, or the
 * torrent is not completely downloaded.
 *
 * `files` is the torrent's file list from qBittorrent (`getTorrentFiles`),
 * and `exported` its `.torrent` (`exportTorrent`). Rust keeps only the
 * tracker-less metadata, and refuses to publish unless it matches the
 * torrent's infohash (spec §6.0 R1).
 */
export async function preparePublish(torrent: Torrent, files: TorrentFile[], exported: Blob): Promise<PublishQuote> {
  if (!isTauri()) {
    await delay(STUB_PREPARE_DELAY_MS)
    return { id: crypto.randomUUID(), costAnt: STUB_QUOTE_ANT, costIsUpperBound: false, payments: 1, isFolder: false, address: fakeAddress(), raw: null }
  }

  // A torrent with files deselected can reach 100% without them; publishing
  // would silently leave them out.
  const missing = files.filter(f => f.progress < 1)
  if (missing.length > 0) {
    throw new Error(`Publish needs every file in the torrent downloaded — ${missing.length} ${missing.length === 1 ? 'is' : 'are'} not.`)
  }

  const raw = await invoke<RawQuote>('prepare_publish', {
    request: {
      publish_id: crypto.randomUUID(),
      torrent_name: torrent.name,
      save_path: torrent.savePath,
      files: files.map(f => ({ index: f.index, name: f.name, size: f.size })),
      infohash_v1: torrent.infohash_v1 || null,
      infohash_v2: torrent.infohash_v2 || null,
      metadata: toBase64(new Uint8Array(await exported.arrayBuffer()))
    }
  })

  const isMerkle = raw.merkle_batches.length > 0
  const costAtto = merkleUpperBoundAtto(raw.merkle_batches) + BigInt(raw.wave_total_atto)
  // One payForMerkleTree per Merkle batch, then one payForQuotes for every
  // wave-batch payment, which sends a transaction per 256 payments.
  const payments = raw.merkle_batches.length + Math.ceil(raw.wave_payments.length / MAX_PAYMENTS_PER_BATCH)

  return { id: raw.publish_id, costAnt: toAnt(costAtto), costIsUpperBound: isMerkle, payments, isFolder: raw.is_folder, address: raw.address, raw }
}

/**
 * Step 2: pay and store. Resolves with the manifest's address once every
 * part, the manifest and the beacons are on the network.
 *
 * If the payment fails and it is certain that nothing was spent, the prepared
 * publish is released. If anything was, or may have been, spent, it is kept
 * and this throws `PaymentIncompleteError`; calling it again with the same
 * quote continues the payment, never repeating a transaction that went through.
 *
 * If storing falls short *after* payment, it throws `PublishStalledError` and
 * the publish can be resumed against the same payment; any other failure after
 * payment says so in its message. None of these may ever read as success.
 */
export async function completePublish(quote: PublishQuote): Promise<PublishOutcome> {
  const raw = quote.raw
  if (!raw) {
    await delay(STUB_PUBLISH_DELAY_MS)
    return { address: quote.address, costAnt: quote.costAnt }
  }

  const publishId = raw.publish_id
  const ledger = ledgers.get(publishId) ?? createLedger(raw)
  ledgers.set(publishId, ledger)

  try {
    // Exempts the prepared publish from its 30-minute expiry, and fails before
    // anything is paid if it has already expired.
    await invoke('begin_payment', { publishId })
    await payOutstanding(ledger)
  } catch (error) {
    const hold = holdOf(ledger)
    if (hold) throw new PaymentIncompleteError(quote, hold, errorText(error))
    ledgers.delete(publishId)
    await invoke('cancel_publish', { publishId, nothingPaid: true }).catch(() => {})
    throw new Error(`Payment failed: ${errorText(error)}`)
  }

  // From here the backend holds the payment, whichever way storing goes.
  ledgers.delete(publishId)
  const result = await invoke<RawConfirm>('confirm_publish', {
    publishId,
    txHashes: ledger.txHashes,
    winnerPoolHashes: ledger.winnerPoolHashes
  })
  return settle(result, toAnt(ledger.steps.reduce((total, step) => total + step.paidAtto, 0n)))
}

/**
 * Continue a stalled publish against the payment already made: no new quote,
 * no wallet prompt. Resolves or throws exactly as `completePublish` does.
 */
export async function resumePublish(publishId: string, costAnt: number): Promise<PublishOutcome> {
  return settle(await invoke<RawConfirm>('resume_publish', { publishId }), costAnt)
}

function settle(result: RawConfirm, costAnt: number): PublishOutcome {
  if (result.state === 'stalled') throw new PublishStalledError(result.publish_id, costAnt, result.message)
  return { address: result.address, costAnt }
}

/** Release a prepared publish the user decided not to pay for. Does nothing once payment has started. */
export async function cancelPublish(quote: PublishQuote): Promise<void> {
  if (quote.raw && !ledgers.has(quote.raw.publish_id)) await invoke('cancel_publish', { publishId: quote.raw.publish_id, nothingPaid: false })
}
