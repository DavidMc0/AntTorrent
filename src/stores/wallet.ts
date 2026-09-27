import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

/** Address the Phase 5 mock "connects" to. Not a real wallet. */
const MOCK_ADDRESS = '0x1234567890AbcdEF1234567890aBcdef12345678'

/** ANT balance the Phase 5 mock reports. */
const MOCK_ANT_BALANCE = 12.5

/**
 * Wallet connection state.
 *
 * **Phase 5: a mock.** `connect()` pretends to connect instantly, so the pin
 * flow's wallet-connected and wallet-disconnected branches can both be
 * exercised. Phase 6 replaces the internals with ant-ui's WalletConnect /
 * AppKit store (`legacy/ant-ui/stores/wallet.ts`) and keeps this surface:
 * `address`, `antBalance`, `isConnected`, `connect`, `disconnect`.
 */
export const useWalletStore = defineStore(
  'wallet',
  () => {
    const address = ref<string | null>(null)
    /** ANT balance, or `null` while unknown. */
    const antBalance = ref<number | null>(null)

    const isConnected = computed(() => address.value !== null)

    /** `0x1234…5678` */
    const shortAddress = computed(() => (address.value ? `${address.value.slice(0, 6)}…${address.value.slice(-4)}` : ''))

    async function connect() {
      address.value = MOCK_ADDRESS
      antBalance.value = MOCK_ANT_BALANCE
    }

    function disconnect() {
      address.value = null
      antBalance.value = null
    }

    return {
      address,
      antBalance,
      isConnected,
      shortAddress,
      connect,
      disconnect,
      $reset: disconnect
    }
  },
  {
    persistence: {
      enabled: true,
      storageItems: [{ storage: localStorage, key: 'autonomiWallet' }]
    }
  }
)
