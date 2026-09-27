import { describe, expect, it } from 'vitest'
import { merkleWorstCaseAtto, SerializedPoolCommitment } from './payment'

const pool = (prices: bigint[]): SerializedPoolCommitment => ({
  pool_hash: '0x00',
  candidates: prices.map(p => ({ rewards_address: '0x01', amount: p.toString() }))
})

describe('merkleWorstCaseAtto', () => {
  it('matches the devnet charge that exposed the ported approval bug', () => {
    // 2026-09-27 devnet: depth 7, 16 candidates at 0.01171875 ANT each. The
    // contract needed 1.5 ANT (0.2142857 per node x 7); the pool sum is 0.1875.
    const price = 11_718_750_000_000_000n
    const cost = merkleWorstCaseAtto(7, [pool(Array(16).fill(price))])
    expect(cost).toBe(1_500_000_000_000_000_000n)
    expect(cost / 7n).toBe(214_285_714_285_714_285n)
  })

  it('uses the upper median, not the sum or the maximum', () => {
    const prices = Array.from({ length: 16 }, (_, i) => BigInt(i + 1)) // 1..16
    // sorted index 8 -> 9; depth 1 doubles it
    expect(merkleWorstCaseAtto(1, [pool(prices.reverse())])).toBe(18n)
  })

  it('takes the most expensive pool', () => {
    expect(merkleWorstCaseAtto(2, [pool(Array(16).fill(10n)), pool(Array(16).fill(30n))])).toBe(120n)
  })

  it('is zero with no pools', () => {
    expect(merkleWorstCaseAtto(5, [])).toBe(0n)
  })
})
