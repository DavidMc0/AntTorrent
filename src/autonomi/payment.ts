import { getAccount, getTransactionReceipt, readContract, switchChain, waitForTransactionReceipt, writeContract } from '@wagmi/core'
import { getTokenAddress, getVaultAddress, getActiveChainId } from './wallet-config'
import paymentVaultAbi from './abi/IPaymentVault.json'
import paymentTokenAbi from './abi/PaymentToken.json'
import { decodeEventLog, formatEther } from 'viem'

/**
 * Optional direct-key signer for devnet runs. ant-ui supplied this through a
 * Nuxt auto-import that never came across in the port, which left every call
 * site below throwing `ReferenceError` at runtime. `wallet.ts` sets it from
 * the devnet manifest, so devnet publishes pay through this same code as a
 * phone wallet does on mainnet; it is an explicit hook rather than a silent
 * global.
 */
let devnetAccount: { address: `0x${string}` } | null = null

export function setDevnetAccount(account: { address: `0x${string}` } | null) {
  devnetAccount = account
}

function getDevnetAccount() {
  return devnetAccount
}

/** Payments per `payForQuotes` transaction: each batch is one wallet confirmation. */
export const MAX_PAYMENTS_PER_BATCH = 256

// Arbitrum produces blocks every ~250ms; viem's default 4s polling is tuned
// for L1. Dropping to 2s reduces the window where we might miss a newly-mined
// block and surface TransactionReceiptNotFoundError for txs that have
// actually landed. viem's built-in retry handles RPC propagation lag.
const RECEIPT_POLL_INTERVAL_MS = 2_000

// wagmi's own default is no timeout at all: a transaction the network dropped
// would leave the publish "paying" until the app is closed.
const RECEIPT_TIMEOUT_MS = 180_000

export type RawPayment = [string, string, string] // [quoteHash, rewardsAddress, amount]

/**
 * A payment was sent, or may have been, and its outcome is not known. It must
 * never be paid again until its transaction is seen to have failed.
 *
 * This is the contract of every payment function below: they return once the
 * payment is confirmed, throw this when they cannot tell, and throw anything
 * else only when that payment certainly did not happen.
 */
export class PaymentUnknownError extends Error {
  constructor(
    /** Null when the wallet never said whether it sent anything. */
    readonly txHash: `0x${string}` | null,
    cause: unknown
  ) {
    super(txHash ? `Transaction ${txHash} is not confirmed: ${errorText(cause)}` : `The wallet did not say whether it paid: ${errorText(cause)}`)
    this.name = 'PaymentUnknownError'
  }
}

/** The short form of a viem error, whose full message lists the whole call. */
export function errorText(error: unknown): string {
  if (!(error instanceof Error)) return String(error)
  return (error as { shortMessage?: string }).shortMessage ?? error.message
}

export interface QuotePaymentResult {
  /** The transaction that paid, which may be a sped-up replacement. */
  txHash: string
  totalPaid: bigint
  /** Gas cost in wei (ETH), including any approval */
  gasSpent: bigint
}

export interface MerklePaymentResult {
  /** Winner pool hash (bytes32 hex) from the MerklePaymentMade event */
  winnerPoolHash: string
  /** Total amount paid */
  totalPaid: bigint
  /** Total gas cost in wei (ETH) across all transactions (payment + approval) */
  gasSpent: bigint
}

/** Serialized pool commitment from Rust backend */
export interface SerializedPoolCommitment {
  pool_hash: string
  candidates: { rewards_address: string; amount: string }[]
}

/** Extract gas cost in wei from a transaction receipt. */
function receiptGasCost(receipt: any): bigint {
  const gasUsed = BigInt(receipt.gasUsed ?? 0)
  const gasPrice = BigInt(receipt.effectiveGasPrice ?? 0)
  return gasUsed * gasPrice
}

/**
 * Get the account for signing transactions.
 */
function getSignerAccount(wagmiConfig: any): `0x${string}` {
  const devnet = getDevnetAccount()
  if (devnet) return devnet.address

  const account = getAccount(wagmiConfig)
  if (!account.address) throw new Error('Wallet not connected')
  return account.address
}

/**
 * Make sure the connected wallet is on the chain we're about to write to.
 * If not, request a switch — wagmi turns this into a `wallet_switchEthereumChain`
 * request which prompts the user in the wallet (extension popup or
 * WalletConnect mobile push). For the direct-key (devnet wallet import)
 * path we skip — that wallet always sits on the manifest's chain.
 */
async function ensureActiveChain(wagmiConfig: any): Promise<void> {
  if (getDevnetAccount()) return
  const target = getActiveChainId()
  const account = getAccount(wagmiConfig)
  if (account.chainId === target) return
  await switchChain(wagmiConfig, { chainId: target })
}

/**
 * Build the account option for writeContract.
 */
function accountOpt(): { account: any } | {} {
  const account = getDevnetAccount()
  return account ? { account } : {}
}

/**
 * Errors that prove a transaction was never sent. Anything not listed counts
 * as "may have been sent": a wallet that times out or drops its connection can
 * still have broadcast. Nonce errors are left out on purpose, because a wallet
 * that rebroadcasts a transaction which already landed reports one.
 */
const NOT_SENT_ERRORS = new Set([
  'UserRejectedRequestError',
  'UnauthorizedProviderError',
  'ConnectorNotConnectedError',
  'ConnectorAccountNotFoundError',
  'ConnectorChainMismatchError',
  'ChainMismatchError',
  'AccountNotFoundError',
  'SwitchChainError',
  'InsufficientFundsError',
  'ExecutionRevertedError',
  'EstimateGasExecutionError'
])
/** EIP-1193 "user rejected", and WalletConnect's own code for it. */
const REJECTED_CODES = [4001, 5000]

function certainlyNotSent(error: unknown): boolean {
  for (let e = error as any; e; e = e.cause) {
    if (NOT_SENT_ERRORS.has(e.name) || REJECTED_CODES.includes(e.code)) return true
  }
  return false
}

/** Send one payment to the PaymentVault. Throws as `PaymentUnknownError` describes. */
async function sendPayment(wagmiConfig: any, functionName: string, args: unknown[]): Promise<`0x${string}`> {
  try {
    return await writeContract(wagmiConfig, {
      abi: paymentVaultAbi,
      address: getVaultAddress(),
      functionName,
      args,
      chainId: getActiveChainId(),
      // V2-231: override both EIP-1559 fees explicitly. viem only
      // auto-estimates the side that's missing, so passing only one
      // produces an invalid pair (maxFee=baseFee < maxPriority).
      // Arbitrum base fees are ~0.02 gwei; 1 gwei cap = ~50× headroom;
      // 0.1 gwei tip is performative (Arbitrum sequencer doesn't
      // tip-prioritize). Ceiling cost: ~1 gwei × ~150k gas ≈ 0.00015 ETH.
      maxFeePerGas: 1_000_000_000n,
      maxPriorityFeePerGas: 100_000_000n,
      ...accountOpt()
    })
  } catch (error) {
    throw certainlyNotSent(error) ? error : new PaymentUnknownError(null, error)
  }
}

/**
 * Wait for a payment that was sent, and return its successful receipt. Throws
 * as `PaymentUnknownError` describes: a revert or a cancellation in the wallet
 * means it was not paid; a timeout or an unreachable RPC means we can't tell.
 */
async function paymentReceipt(wagmiConfig: any, hash: `0x${string}`) {
  const chainId = getActiveChainId()
  let replacement: { reason: 'cancelled' | 'replaced' | 'repriced'; transactionReceipt: { transactionHash: `0x${string}` } } | null = null
  let receipt
  let failure: unknown = null
  try {
    receipt = await waitForTransactionReceipt(wagmiConfig, {
      hash,
      chainId,
      pollingInterval: RECEIPT_POLL_INTERVAL_MS,
      timeout: RECEIPT_TIMEOUT_MS,
      onReplaced: (r: any) => (replacement = r)
    })
  } catch (error) {
    // wagmi throws the same plain Error for a revert as for anything else, so
    // read the receipt itself to tell "failed" from "don't know".
    failure = error
  }
  // Assigned in a callback, which TypeScript's narrowing does not see.
  const replaced = replacement as { reason: string; transactionReceipt: { transactionHash: `0x${string}` } } | null
  if (replaced?.reason === 'cancelled') throw new Error('The payment was cancelled in the wallet')
  // Some other transaction took its place; it may or may not have paid.
  if (replaced?.reason === 'replaced') throw new PaymentUnknownError(hash, new Error('it was replaced by another transaction'))

  receipt ??= await getTransactionReceipt(wagmiConfig, { hash: replaced?.transactionReceipt.transactionHash ?? hash, chainId }).catch(() => null)
  if (!receipt) throw new PaymentUnknownError(hash, failure)
  if (receipt.status === 'reverted') throw new Error(`The payment transaction failed, so nothing was paid by it: ${errorText(failure)}`)
  return receipt
}

/**
 * Pay for one batch of store quotes (at most `MAX_PAYMENTS_PER_BATCH`) via the
 * PaymentVault contract (wave-batch path), in one transaction.
 *
 * `allowance` is what to approve if the current ERC20 allowance is short: pass
 * the total of every batch still to pay, so the wallet asks once.
 */
export async function payQuoteBatch(wagmiConfig: any, batch: RawPayment[], allowance: bigint): Promise<QuotePaymentResult> {
  await ensureActiveChain(wagmiConfig)
  const approvalGas = await ensureAllowance(wagmiConfig, allowance)
  const input = batch.map(([quoteHash, rewardsAddress, amount]) => [rewardsAddress, amount, quoteHash])
  const hash = await sendPayment(wagmiConfig, 'payForQuotes', [input])
  const result = await confirmQuoteBatch(wagmiConfig, batch, hash)
  return { ...result, gasSpent: result.gasSpent + approvalGas }
}

/** Find out what became of a quote batch already sent as `hash`. Never pays. */
export async function confirmQuoteBatch(wagmiConfig: any, batch: RawPayment[], hash: `0x${string}`): Promise<QuotePaymentResult> {
  const receipt = await paymentReceipt(wagmiConfig, hash)
  return { txHash: receipt.transactionHash, totalPaid: quoteTotalAtto(batch), gasSpent: receiptGasCost(receipt) }
}

export function quoteTotalAtto(payments: RawPayment[]): bigint {
  return payments.reduce((sum, [, , amount]) => sum + BigInt(amount), 0n)
}

/**
 * Worst-case cost of one Merkle batch, in atto.
 *
 * The PaymentVault charges the winning pool `median16(prices) * 2^depth`
 * (upper median, index 8 of 16), split across `depth` winning nodes. Which
 * pool wins is only known on-chain, so the worst case is the maximum across
 * pools. Mirrors evmlib's `estimate_merkle_payment_cost`.
 *
 * ant-ui approved the most expensive pool's *sum* instead. On the devnet
 * (2026-09-27, depth 7, 16 x 0.01171875 ANT) that approved 0.1875 ANT against
 * a real charge of 1.5 ANT, and `payForMerkleTree` reverted with
 * `ERC20InsufficientAllowance` on the first per-node transfer (1.5 / 7).
 */
export function merkleWorstCaseAtto(depth: number, poolCommitments: SerializedPoolCommitment[]): bigint {
  const multiplier = 1n << BigInt(depth)
  return poolCommitments.reduce((max, pool) => {
    const prices = pool.candidates.map(c => BigInt(c.amount)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    if (prices.length === 0) return max
    const cost = prices[Math.floor(prices.length / 2)] * multiplier
    return cost > max ? cost : max
  }, 0n)
}

/**
 * Pay for merkle tree via the PaymentVault contract (merkle path).
 * Single transaction for all chunks — lower gas for large uploads.
 */
export async function payForMerkleTree(wagmiConfig: any, depth: number, poolCommitments: SerializedPoolCommitment[], merkleTimestamp: bigint): Promise<MerklePaymentResult> {
  await ensureActiveChain(wagmiConfig)

  const commitments = poolCommitments.map(pc => ({
    poolHash: pc.pool_hash as `0x${string}`,
    candidates: pc.candidates.map(c => ({
      rewardsAddress: c.rewards_address as `0x${string}`,
      amount: BigInt(c.amount)
    }))
  }))

  const approvalGas = await ensureAllowance(wagmiConfig, merkleWorstCaseAtto(depth, poolCommitments))
  const hash = await sendPayment(wagmiConfig, 'payForMerkleTree', [depth, commitments, merkleTimestamp])
  const result = await confirmMerklePayment(wagmiConfig, hash)
  return { ...result, gasSpent: result.gasSpent + approvalGas }
}

/** Find out what became of a Merkle payment already sent as `hash`. Never pays. */
export async function confirmMerklePayment(wagmiConfig: any, hash: `0x${string}`): Promise<MerklePaymentResult> {
  const receipt = await paymentReceipt(wagmiConfig, hash)

  // Extract winnerPoolHash from MerklePaymentMade event
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({
        abi: paymentVaultAbi,
        data: log.data,
        topics: log.topics
      })
      if (decoded.eventName === 'MerklePaymentMade') {
        const args = decoded.args as unknown as { winnerPoolHash: string; totalAmount: bigint }
        return {
          winnerPoolHash: args.winnerPoolHash,
          totalPaid: args.totalAmount,
          gasSpent: receiptGasCost(receipt)
        }
      }
    } catch {
      // Not our event, skip
    }
  }

  // The transaction succeeded, so it may well have paid: never pay it again.
  throw new PaymentUnknownError(hash, new Error('MerklePaymentMade event not found in transaction receipt'))
}

/**
 * Ensure the PaymentVault has sufficient ERC20 allowance.
 * Returns gas spent on approval (0 if no approval needed).
 */
async function ensureAllowance(wagmiConfig: any, needed: bigint): Promise<bigint> {
  const ownerAddress = getSignerAccount(wagmiConfig)

  const currentAllowance = (await readContract(wagmiConfig, {
    abi: paymentTokenAbi,
    address: getTokenAddress(),
    functionName: 'allowance',
    args: [ownerAddress, getVaultAddress()],
    chainId: getActiveChainId()
  })) as bigint

  if (currentAllowance >= needed) return 0n

  const hash = await writeContract(wagmiConfig, {
    abi: paymentTokenAbi,
    address: getTokenAddress(),
    functionName: 'approve',
    args: [getVaultAddress(), needed],
    chainId: getActiveChainId(),
    // V2-231: override BOTH fees so EIP-1559's maxFee >= maxPriority holds.
    maxFeePerGas: 1_000_000_000n,
    maxPriorityFeePerGas: 100_000_000n,
    ...accountOpt()
  })

  const receipt = await waitForTransactionReceipt(wagmiConfig, {
    hash,
    chainId: getActiveChainId(),
    pollingInterval: RECEIPT_POLL_INTERVAL_MS,
    timeout: RECEIPT_TIMEOUT_MS
  })
  return receiptGasCost(receipt)
}

/**
 * Format a nano-token amount to a human-readable string.
 */
export function formatNanoTokens(nanoStr: string): string {
  try {
    const nanos = BigInt(nanoStr)
    const whole = nanos / 1_000_000_000_000_000_000n
    const frac = (nanos % 1_000_000_000_000_000_000n) / 1_000_000_000_000_000n
    if (frac > 0n) {
      return `${whole}.${frac.toString().padStart(3, '0')} ANT`
    }
    return `${whole} ANT`
  } catch {
    return `${nanoStr} atto`
  }
}

/**
 * Format gas cost in wei to a human-readable ETH string.
 */
export function formatGasCost(weiStr: string): string {
  try {
    return `${parseFloat(formatEther(BigInt(weiStr))).toFixed(6)} ETH`
  } catch {
    return `${weiStr} wei`
  }
}
