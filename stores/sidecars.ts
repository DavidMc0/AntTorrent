import { defineStore } from 'pinia'
import { invoke } from '@tauri-apps/api/core'

/**
 * Minimal sidecar-lifecycle store: ensures the qbittorrent sidecar (and,
 * once 2d lands, x0xd) is running and exposes its resolved URL. Full status
 * UI (retry/reconnect, torrent data) is part of the VueTorrent-merge
 * follow-up — this only covers the Phase 2 process-lifecycle scope.
 */
export const useSidecarsStore = defineStore('sidecars', {
  state: () => ({
    qbitUrl: null as string | null,
    qbitPort: null as number | null,
  }),

  actions: {
    /** Ensure the qbittorrent sidecar is running. Fire-and-forget style,
     *  matching nodesStore.init() — logs and continues on failure rather
     *  than blocking app startup. */
    async init() {
      try {
        const url = await invoke<string>('ensure_qbittorrent_running')
        this.qbitUrl = url
        this.qbitPort = Number(new URL(url).port)
      } catch (e) {
        console.warn('Could not ensure qbittorrent is running:', e)
      }
    },

    /** Read the resolved WebUI port independently of `init()` having run
     *  first (e.g. a later page mount). */
    async loadQbitPort() {
      try {
        this.qbitPort = await invoke<number>('get_qbit_port')
      } catch (e) {
        console.warn('Could not read qbittorrent port:', e)
      }
    },
  },
})
