import { ConnectionStatus, retryAutonomi, startAutonomi } from '@/autonomi/connection'
import { initWallet } from '@/autonomi/wallet'
import { isTauri } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useWalletStore } from './wallet'

/**
 * Whether AntTorrent can talk to Autonomi right now. Consumes the Tauri
 * bridge only.
 *
 * In a plain browser (the demo) there is no bridge; the store reports
 * `connected` so the stubbed Publish flow stays usable.
 */
export const useAutonomiNetworkStore = defineStore('autonomiNetwork', () => {
  const status = ref<ConnectionStatus>(isTauri() ? { status: 'idle' } : { status: 'connected' })
  let started = false

  const isConnected = computed(() => status.value.status === 'connected')
  const failureReason = computed(() => (status.value.status === 'failed' ? status.value.reason : null))

  /** Idempotent. Called once the app shell is up. */
  async function start() {
    if (started || !isTauri()) return
    started = true
    const walletStore = useWalletStore()
    try {
      const devnetKey = await startAutonomi(next => (status.value = next))
      await initWallet(devnetKey, walletStore.setAddress)
    } catch (error) {
      console.error('[autonomi] start-up failed:', error)
      status.value = { status: 'failed', reason: String(error) }
    }
  }

  return { status, isConnected, failureReason, start, retry: retryAutonomi }
})
