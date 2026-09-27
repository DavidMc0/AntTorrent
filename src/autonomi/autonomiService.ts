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
 *  1. `preparePublish` — Rust encrypts (tarring a folder first), quotes the
 *     content and the beacon, and parks the upload. Nothing is paid.
 *  2. `completePublish` — the wallet pays, then Rust stores the content and,
 *     only after that succeeds, the beacon.
 *
 * Inside Tauri these call `publish_ops.rs`. In a plain browser (the
 * VueTorrent demo, no Tauri bridge) they fall back to stubs, so the UI can
 * still be exercised end-to-end without a network or a wallet.
 */
import { Torrent } from '@/types/vuetorrent'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { formatUnits } from 'viem'
import { payForMerkleTree, payForQuotes, RawPayment, SerializedPoolCommitment } from './payment'
import { getWagmiConfig } from './wallet'

/** What `prepare_publish` returns (`PublishQuote` in publish_ops.rs). */
interface RawQuote {
  publish_id: string
  payment_mode: 'wave-batch' | 'merkle'
  content_payments: RawPayment[]
  merkle_batches: { depth: number; pool_commitments: SerializedPoolCommitment[]; timestamp: number }[]
  beacon_payments: RawPayment[]
  wave_total_atto: string
  address: string
  beacon_address: string
  total_chunks: number
  already_stored: number
  is_folder: boolean
}

/** What `confirm_publish` returns (`PublishResult` in publish_ops.rs). */
interface RawResult {
  address: string
  beacon_address: string
  beacon_stored: boolean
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

/**
 * Upper bound for a Merkle publish: per batch the contract charges one pool,
 * at most the most expensive pool; summed over batches.
 */
function merkleUpperBoundAtto(batches: RawQuote['merkle_batches']): bigint {
  return batches.reduce((total, batch) => {
    const maxPool = batch.pool_commitments.reduce((max, pool) => {
      const sum = pool.candidates.reduce((s, c) => s + BigInt(c.amount), 0n)
      return sum > max ? sum : max
    }, 0n)
    return total + maxPool
  }, 0n)
}

// ── API ──

/**
 * Step 1: quote a publish. Returns the cost to show before the user
 * confirms. Throws if Autonomi is unreachable or the content is missing.
 */
export async function preparePublish(torrent: Torrent): Promise<PublishQuote> {
  if (!isTauri()) {
    await delay(STUB_PREPARE_DELAY_MS)
    return { id: crypto.randomUUID(), costAnt: STUB_QUOTE_ANT, costIsUpperBound: false, payments: 1, isFolder: false, address: fakeAddress(), raw: null }
  }

  const raw = await invoke<RawQuote>('prepare_publish', {
    request: {
      publish_id: crypto.randomUUID(),
      content_path: torrent.content_path,
      infohash_v1: torrent.infohash_v1 || null,
      infohash_v2: torrent.infohash_v2 || null
    }
  })

  const beaconAtto = raw.beacon_payments.reduce((s, [, , amount]) => s + BigInt(amount), 0n)
  const isMerkle = raw.payment_mode === 'merkle'
  const costAtto = isMerkle ? merkleUpperBoundAtto(raw.merkle_batches) + beaconAtto : BigInt(raw.wave_total_atto)
  // Wave-batch: content and beacon share one payForQuotes call. Merkle: one
  // payForMerkleTree per batch, plus one payForQuotes for the beacon.
  const waveCalls = raw.content_payments.length + raw.beacon_payments.length > 0 ? 1 : 0
  const payments = isMerkle ? raw.merkle_batches.length + (raw.beacon_payments.length > 0 ? 1 : 0) : waveCalls

  return { id: raw.publish_id, costAnt: toAnt(costAtto), costIsUpperBound: isMerkle, payments, isFolder: raw.is_folder, address: raw.address, raw }
}

/**
 * Step 2: pay and store. Resolves with the public address once the content
 * and the beacon are both on the network.
 *
 * If the payment itself fails, nothing was spent and the prepared publish is
 * released. If storing fails *after* payment, the error says so — that is
 * the case where money can be lost, and it must never read as success.
 */
export async function completePublish(quote: PublishQuote): Promise<PublishOutcome> {
  const raw = quote.raw
  if (!raw) {
    await delay(STUB_PUBLISH_DELAY_MS)
    return { address: quote.address, costAnt: quote.costAnt }
  }

  const config = getWagmiConfig()
  let paidAtto = 0n
  let txHashes: Record<string, string> = {}
  const winnerPoolHashes: (string | null)[] = []

  try {
    if (raw.payment_mode === 'merkle') {
      for (const batch of raw.merkle_batches) {
        const result = await payForMerkleTree(config, batch.depth, batch.pool_commitments, BigInt(batch.timestamp))
        winnerPoolHashes.push(result.winnerPoolHash)
        paidAtto += result.totalPaid
      }
      const beacon = await payForQuotes(config, raw.beacon_payments)
      txHashes = beacon.txHashMap
      paidAtto += beacon.totalPaid
    } else {
      const result = await payForQuotes(config, [...raw.content_payments, ...raw.beacon_payments])
      txHashes = result.txHashMap
      paidAtto += result.totalPaid
    }
  } catch (error) {
    // A Merkle publish may have paid some batches before failing; those are
    // spent. Only release the parked upload when nothing was paid.
    if (paidAtto === 0n && winnerPoolHashes.length === 0) {
      await invoke('cancel_publish', { publishId: raw.publish_id }).catch(() => {})
    }
    throw new Error(`Payment failed: ${error instanceof Error ? error.message : String(error)}`)
  }

  const result = await invoke<RawResult>('confirm_publish', {
    publishId: raw.publish_id,
    txHashes,
    winnerPoolHashes
  })
  return { address: result.address, costAnt: toAnt(paidAtto) }
}

/** Release a prepared publish the user decided not to pay for. */
export async function cancelPublish(quote: PublishQuote): Promise<void> {
  if (quote.raw) await invoke('cancel_publish', { publishId: quote.raw.publish_id })
}
