import { getTransactionReceipt, waitForTransactionReceipt, writeContract } from '@wagmi/core'
import { invoke } from '@tauri-apps/api/core'
import { encodeAbiParameters, encodeEventTopics } from 'viem'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import paymentVaultAbi from './abi/IPaymentVault.json'
import { cancelPublish, completePublish, PaymentIncompleteError, PublishQuote, PublishStalledError } from './autonomiService'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: () => true }))
vi.mock('./wallet', () => ({ getWagmiConfig: () => ({}) }))
vi.mock('./wallet-config', () => ({ getActiveChainId: () => 1, getTokenAddress: () => '0xtoken', getVaultAddress: () => '0xvault' }))
vi.mock('@wagmi/core', () => ({
  getAccount: () => ({ address: '0xme', chainId: 1 }),
  switchChain: vi.fn(),
  // Always enough allowance, so every writeContract below is a payment.
  readContract: vi.fn(async () => 10n ** 30n),
  writeContract: vi.fn(),
  waitForTransactionReceipt: vi.fn(),
  getTransactionReceipt: vi.fn()
}))

const ATTO = 10n ** 18n
const WINNER = `0x${'ab'.repeat(32)}`

const named = (name: string, message = name) => Object.assign(new Error(message), { name })
const rejected = () => new Error('call failed', { cause: named('UserRejectedRequestError', 'User rejected the request.') })
const timedOut = () => named('WaitForTransactionReceiptTimeoutError', 'Timed out while waiting')
const success = (hash: string, logs: unknown[] = []) => ({ status: 'success', transactionHash: hash, gasUsed: 1n, effectiveGasPrice: 1n, logs }) as any

let nextId = 0
/** `waves` payments of 1 ANT each (256 to a transaction), after `merkle` Merkle batches. */
function quote({ waves = 0, merkle = 0 }): PublishQuote {
  const id = `pub-${nextId++}`
  const raw = {
    publish_id: id,
    wave_payments: Array.from({ length: waves }, (_, i) => [`q${i}`, '0xnode', ATTO.toString()]),
    merkle_batches: Array.from({ length: merkle }, () => ({ depth: 1, pool_commitments: [], timestamp: 1 }))
  }
  return { id, costAnt: waves, costIsUpperBound: false, payments: 1, isFolder: false, address: 'ad'.repeat(32), raw: raw as any }
}

function merkleReceipt(hash: string) {
  const event = (paymentVaultAbi as any[]).find(e => e.type === 'event' && e.name === 'MerklePaymentMade')
  const values: Record<string, unknown> = { winnerPoolHash: WINNER, depth: 1, totalAmount: 5n * ATTO, merklePaymentTimestamp: 1n }
  const data = event.inputs.filter((i: any) => !i.indexed)
  return success(hash, [
    {
      topics: encodeEventTopics({ abi: [event], args: values } as any),
      data: encodeAbiParameters(
        data,
        data.map((i: any) => values[i.name])
      )
    }
  ])
}

const calls = (command: string) => vi.mocked(invoke).mock.calls.filter(([c]) => c === command)
/** Quote hashes paid by each payForQuotes transaction. */
const paidBatches = () => vi.mocked(writeContract).mock.calls.map(([, p]) => (p.args as any)[0].map((payment: string[]) => payment[2]) as string[])

async function failure(q: PublishQuote): Promise<any> {
  return completePublish(q).then(
    () => expect.unreachable('the publish should have failed'),
    error => error
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(waitForTransactionReceipt).mockImplementation(async (_, { hash }) => success(hash))
  vi.mocked(getTransactionReceipt).mockRejectedValue(named('TransactionReceiptNotFoundError'))
  vi.mocked(invoke).mockImplementation(async command => (command === 'confirm_publish' ? { state: 'complete', address: 'done' } : undefined))
})

describe('completePublish', () => {
  it('starts the payment with the backend before asking the wallet', async () => {
    vi.mocked(writeContract).mockImplementation(async () => {
      expect(calls('begin_payment')).toHaveLength(1)
      return '0x1'
    })
    expect(await completePublish(quote({ waves: 2 }))).toEqual({ address: 'done', costAnt: 2 })
  })

  it('pays nothing if the prepared publish has expired', async () => {
    vi.mocked(invoke).mockImplementation(async command => {
      if (command === 'begin_payment') throw 'This publish has expired — start again'
    })
    expect((await failure(quote({ waves: 1 }))).message).toContain('expired')
    expect(writeContract).not.toHaveBeenCalled()
  })

  it('releases the publish when the first payment is rejected in the wallet', async () => {
    const q = quote({ waves: 1 })
    vi.mocked(writeContract).mockRejectedValue(rejected())
    expect(await failure(q)).not.toBeInstanceOf(PaymentIncompleteError)
    expect(calls('cancel_publish')).toEqual([['cancel_publish', { publishId: q.id, nothingPaid: true }]])
  })

  it('keeps a part-paid publish when the second transaction fails, then pays only the rest', async () => {
    const q = quote({ waves: 300 })
    vi.mocked(writeContract).mockResolvedValueOnce('0x1').mockRejectedValueOnce(rejected()).mockResolvedValueOnce('0x2')

    const error = await failure(q)
    expect(error).toBeInstanceOf(PaymentIncompleteError)
    expect(error.hold).toBe('partial')
    await cancelPublish(q)
    expect(calls('cancel_publish')).toHaveLength(0)
    expect(calls('confirm_publish')).toHaveLength(0)

    expect((await completePublish(error.quote)).costAnt).toBe(300)
    expect(paidBatches().map(b => b.length)).toEqual([256, 44, 44])
    expect(paidBatches()[2][0]).toBe('q256')
    const { txHashes } = calls('confirm_publish')[0][1] as any
    expect(Object.keys(txHashes)).toHaveLength(300)
    expect([txHashes.q0, txHashes.q299]).toEqual(['0x1', '0x2'])
  })

  it('treats a reverted second transaction as unpaid', async () => {
    vi.mocked(writeContract).mockResolvedValueOnce('0x1').mockResolvedValueOnce('0x2').mockResolvedValueOnce('0x3')
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(success('0x1')).mockRejectedValueOnce(new Error('unknown reason'))
    vi.mocked(getTransactionReceipt).mockResolvedValueOnce({ ...success('0x2'), status: 'reverted' })

    const error = await failure(quote({ waves: 300 }))
    expect(error.hold).toBe('partial')
    await completePublish(error.quote)
    expect(writeContract).toHaveBeenCalledTimes(3)
  })

  it('does not repeat a Merkle batch that was paid', async () => {
    vi.mocked(writeContract).mockResolvedValueOnce('0x1').mockRejectedValueOnce(rejected()).mockResolvedValueOnce('0x2')
    vi.mocked(waitForTransactionReceipt).mockResolvedValueOnce(merkleReceipt('0x1'))

    const error = await failure(quote({ merkle: 1, waves: 1 }))
    expect(error.hold).toBe('partial')
    expect((await completePublish(error.quote)).costAnt).toBe(6)
    expect(vi.mocked(writeContract).mock.calls.map(([, p]) => p.functionName)).toEqual(['payForMerkleTree', 'payForQuotes', 'payForQuotes'])
    expect(calls('confirm_publish')[0][1]).toMatchObject({ winnerPoolHashes: [WINNER], txHashes: { q0: '0x2' } })
  })

  it('keeps the publish on a receipt timeout, and checks again instead of paying again', async () => {
    vi.mocked(writeContract).mockResolvedValue('0x1')
    vi.mocked(waitForTransactionReceipt).mockRejectedValueOnce(timedOut()).mockRejectedValueOnce(timedOut())

    const error = await failure(quote({ waves: 1 }))
    expect(error.hold).toBe('unknown')
    expect(error.message).toContain('0x1')
    expect((await failure(error.quote)).hold).toBe('unknown')
    expect(calls('cancel_publish')).toHaveLength(0)

    expect((await completePublish(error.quote)).costAnt).toBe(1)
    expect(writeContract).toHaveBeenCalledTimes(1)
    expect(calls('confirm_publish')[0][1]).toMatchObject({ txHashes: { q0: '0x1' } })
  })

  it('waits for a receipt with a time limit', async () => {
    vi.mocked(writeContract).mockResolvedValue('0x1')
    await completePublish(quote({ waves: 1 }))
    // wagmi's default is to wait for ever.
    expect(vi.mocked(waitForTransactionReceipt).mock.calls[0][1].timeout).toBeGreaterThan(0)
  })

  it('never pays again when the wallet did not say whether it sent the payment', async () => {
    vi.mocked(writeContract).mockRejectedValue(new Error('Request expired. Please try again.'))
    const error = await failure(quote({ waves: 1 }))
    expect(error.hold).toBe('unconfirmable')
    expect((await failure(error.quote)).hold).toBe('unconfirmable')
    expect(writeContract).toHaveBeenCalledTimes(1)
    expect(calls('cancel_publish')).toHaveLength(0)
  })

  it('records the replacement when the payment was sped up in the wallet', async () => {
    vi.mocked(writeContract).mockResolvedValue('0x1')
    vi.mocked(waitForTransactionReceipt).mockImplementation(async (_, { onReplaced }) => {
      onReplaced?.({ reason: 'repriced', transactionReceipt: success('0x9') } as any)
      return success('0x9')
    })
    await completePublish(quote({ waves: 1 }))
    expect(calls('confirm_publish')[0][1]).toMatchObject({ txHashes: { q0: '0x9' } })
  })

  it('does not take a payment cancelled in the wallet for a paid one', async () => {
    vi.mocked(writeContract).mockResolvedValue('0x1')
    vi.mocked(waitForTransactionReceipt).mockImplementation(async (_, { onReplaced }) => {
      onReplaced?.({ reason: 'cancelled', transactionReceipt: success('0x9') } as any)
      return success('0x9')
    })
    const error = await failure(quote({ waves: 1 }))
    expect(error).not.toBeInstanceOf(PaymentIncompleteError)
    expect(calls('confirm_publish')).toHaveLength(0)
    expect(calls('cancel_publish')).toHaveLength(1)
  })

  it('reports a stall with what was paid', async () => {
    vi.mocked(writeContract).mockResolvedValue('0x1')
    vi.mocked(invoke).mockImplementation(async command => (command === 'confirm_publish' ? { state: 'stalled', publish_id: 'p', message: 'short' } : undefined))
    const error = await failure(quote({ waves: 1 }))
    expect(error).toBeInstanceOf(PublishStalledError)
    expect(error.costAnt).toBe(1)
  })
})
