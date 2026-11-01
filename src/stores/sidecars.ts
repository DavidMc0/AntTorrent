import { invoke, isTauri } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import qbit from '@/services/qbit'
import QBitProvider from '@/services/qbit/QbitProvider'
import { useAuthStore } from './auth'

export type SidecarStatus = 'idle' | 'connecting' | 'ready' | 'failed'

/**
 * Connects the frontend to the qBittorrent sidecar that Rust has already
 * started, and reports the outcome. Status reporting only.
 *
 * It deliberately does **not** start anything. Sidecar startup was moved into
 * Rust's `setup()` hook (§5.0a) so the lifecycle is symmetric with the
 * `RunEvent::Exit` shutdown hook and independent of the UI mounting. The old
 * ant-ui store invoked `ensure_qbittorrent_running` from the root component;
 * re-introducing that would recreate the bug where the app killed a
 * qBittorrent it never started.
 *
 * The port is always read via `get_qbit_port` and never hardcoded — it moves
 * when something else holds 18080.
 */
export const useSidecarsStore = defineStore('sidecars', () => {
  const status = ref<SidecarStatus>('idle')
  const error = ref<string | null>(null)
  const port = ref<number | null>(null)

  const isReady = computed(() => status.value === 'ready')
  const baseUrl = computed(() => (port.value === null ? null : `http://127.0.0.1:${port.value}`))

  /**
   * Resolve the sidecar's port, point the qBittorrent client at it, and
   * establish a session. Resolves to true when the API is usable.
   */
  async function connect(): Promise<boolean> {
    if (!isTauri()) {
      // Browser dev: the Vite proxy serves /api, so the relative baseURL in
      // QBitProvider is already correct and there is no sidecar to resolve.
      status.value = 'ready'
      return true
    }

    status.value = 'connecting'
    error.value = null

    try {
      // Rust starts qBittorrent in `setup()`, in parallel with the webview
      // loading. Wait for that to finish first: logging in to a port nobody
      // is listening on yet fails like a rejected password, and the port may
      // have moved to a fallback while it started. Rejects with the reason if
      // startup failed.
      await invoke<string>('wait_for_qbittorrent')

      const resolvedPort = await invoke<number>('get_qbit_port')
      port.value = resolvedPort
      QBitProvider.getInstance().setBaseUrl(`http://127.0.0.1:${resolvedPort}`)

      const credentials = await invoke<{ username: string; password: string }>('get_qbit_credentials')

      const authStore = useAuthStore()
      await authStore.login(credentials.username, credentials.password)

      if (!authStore.isAuthenticated) {
        // Reachability is not the same as ownership: something else may hold
        // this port, or the profile's password may have been changed in
        // qBittorrent's own UI. Either way the session is unusable.
        throw new Error(`qBittorrent on port ${resolvedPort} rejected the stored credentials`)
      }

      status.value = 'ready'
      return true
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      status.value = 'failed'
      console.error('[sidecars] qBittorrent connection failed:', error.value)
      return false
    }
  }

  return {
    status,
    error,
    port,
    isReady,
    baseUrl,
    connect,
    // Kept so a caller can re-check the live session without reconnecting.
    refresh: async () => await qbit.getAuthenticationStatus()
  }
})
