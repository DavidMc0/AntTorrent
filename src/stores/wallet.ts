import { disconnectWallet, openConnect, readAntBalance } from '@/autonomi/wallet'
import { isTauri } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/** Address the browser demo "connects" to. Not a real wallet. */
const MOCK_ADDRESS = '0x1234567890AbcdEF1234567890aBcdef12345678'

/** ANT balance the browser demo reports. */
const MOCK_ANT_BALANCE = 12.5

/** How often a connected wallet's ANT balance is re-read. */
const BALANCE_REFRESH_MS = 30_000

/**
 * The wallet the Publish flow pays from.
 *
 * Inside the Tauri app this is real: WalletConnect on mainnet, the devnet
 * manifest's key on a local devnet (see `@/autonomi/wallet`). In a plain
 * browser — the VueTorrent demo / MockProvider — it stays a mock, so the UI
 * can still be exercised without a phone or a network.
 *
 * `setAddress` is called by the wallet layer whenever the connected account
 * changes; nothing else writes `address`.
 */
export const useWalletStore = defineStore('wallet', () => {
  const address = ref<string | null>(null)
  /** ANT balance, or `null` while unknown. */
  const antBalance = ref<number | null>(null)
  const isMock = !isTauri()

  const isConnected = computed(() => address.value !== null)

  /** `0x1234…5678` */
  const shortAddress = computed(() => (address.value ? `${address.value.slice(0, 6)}…${address.value.slice(-4)}` : ''))

  let balanceTimer: ReturnType<typeof setInterval> | undefined

  async function refreshBalance() {
    if (isMock || !address.value) return
    try {
      antBalance.value = await readAntBalance(address.value)
    } catch (error) {
      console.warn('[wallet] could not read ANT balance:', error)
    }
  }

  function setAddress(next: string | null) {
    address.value = next
    antBalance.value = isMock && next ? MOCK_ANT_BALANCE : null
    clearInterval(balanceTimer)
    if (next && !isMock) {
      refreshBalance()
      balanceTimer = setInterval(refreshBalance, BALANCE_REFRESH_MS)
    }
  }

  async function connect() {
    if (isMock) setAddress(MOCK_ADDRESS)
    else await openConnect()
  }

  async function disconnect() {
    if (isMock) setAddress(null)
    else await disconnectWallet()
  }

  return {
    address,
    antBalance,
    isMock,
    isConnected,
    shortAddress,
    setAddress,
    refreshBalance,
    connect,
    disconnect,
    $reset: () => setAddress(null)
  }
})
