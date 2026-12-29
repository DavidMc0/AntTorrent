import { cancelPublish, completePublish, PaymentHold, PaymentIncompleteError, PublishOutcome, PublishQuote, PublishStalledError, resumePublish } from '@/autonomi/autonomiService'
import { backendStorage } from '@/services/backend'
import { Torrent } from '@/types/vuetorrent'
import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowReactive, watch } from 'vue'
import { useTorrentStore } from './torrents'

/**
 * Where a torrent's content stands with respect to Autonomi.
 *
 * `interrupted` means an upload started and did not finish — including the
 * case where the app was closed mid-upload. It is distinct from `unpinned`
 * because money may already have been spent.
 */
export type AutonomiPinStatus = 'unpinned' | 'uploading' | 'pinned' | 'interrupted'

/** Sidebar filter values. `notPinned` covers completed torrents not yet stored. */
export type AutonomiFilter = 'pinned' | 'notPinned'

export interface AutonomiPin {
  status: AutonomiPinStatus
  /** Public Autonomi content address, once a publish has succeeded. */
  address?: string
  /** Cost in ANT actually paid, once known. */
  cost?: number
  uploadedAt?: Date
}

/** A torrent qBittorrent reports as fully downloaded. */
function isCompleted(torrent: Torrent): boolean {
  return torrent.progress >= 1
}

/**
 * JSON has no Date, so `uploadedAt` returns as a string unless it is revived
 * on the way in. The plugin otherwise defaults to plain `JSON.parse`.
 */
const pinSerializer = {
  deserialize: (value: string) => {
    const parsed = JSON.parse(value)
    for (const pin of Object.values<AutonomiPin>(parsed?.pins ?? {})) {
      if (pin.uploadedAt) pin.uploadedAt = new Date(pin.uploadedAt)
    }
    return parsed
  }
}

/** Where the persistence plugin puts this store: `plugins/pinia.ts`'s prefix, then the item's key. */
const RECORDS_KEY = 'vuetorrent_autonomiPins'

/**
 * Clear all local settings except the publish records, which are the only
 * trace of what the user has paid for. The sidebar filter saved with them is a
 * setting, so it is reset.
 */
export function clearLocalSettings() {
  const saved = localStorage.getItem(RECORDS_KEY)
  localStorage.clear()
  sessionStorage.clear()
  if (saved === null) return

  let records = saved
  try {
    const { pins, hasPublished } = JSON.parse(saved)
    records = JSON.stringify({ pins, hasPublished })
  } catch {
    // Not readable, but not ours to throw away either: keep it as it is.
  }
  localStorage.setItem(RECORDS_KEY, records)
}

/**
 * Maps torrent infohashes to their Autonomi pin state.
 *
 * Every completed torrent is represented automatically as `unpinned` the
 * first time it is seen, so the Phase 5 UI can render a badge for each row
 * without the store needing to be primed.
 *
 * Persisted to `backendStorage` **and** `localStorage`, following
 * `stores/vuetorrent.ts`. `backendStorage` is qBittorrent's own config store,
 * which is the right home for this: a pin belongs to the torrent, not to the
 * desktop install, so it should follow the qBittorrent instance rather than
 * the machine. (The Phase 4 brief named the Tauri store plugin; it is not
 * installed at any layer here, and adopting it would pull Rust changes into a
 * frontend-only phase. See docs/PROGRESS.md.)
 */
export const useAutonomiStore = defineStore(
  'autonomi',
  () => {
    const torrentStore = useTorrentStore()

    /** Keyed by torrent hash. */
    const pins = reactive<Record<string, AutonomiPin>>({})

    /**
     * Hashes this session started uploading. Not persisted, and deliberately
     * not reactive — it exists only to tell a live upload apart from one
     * stranded by a previous run. See `reconcileInterrupted`.
     */
    const sessionUploads = new Set<string>()

    /**
     * Whether this user has ever completed a Publish. Until they have, the
     * Publish dialog demands a typed confirmation. Persisted with the pins.
     */
    const hasPublished = ref(false)

    const autonomiFilter = ref<AutonomiFilter[]>([])
    const isAutonomiFilterActive = ref(true)

    const pinnedCount = computed(() => Object.values(pins).filter(pin => pin.status === 'pinned').length)

    /** Completed torrents currently in qBittorrent that are not stored on Autonomi. */
    const notPinnedCount = computed(() => torrentStore.torrents.filter(t => isCompleted(t) && !isPinned(t.hash)).length)

    function getPin(hash: string): AutonomiPin {
      return pins[hash] ?? { status: 'unpinned' }
    }

    function isPinned(hash: string): boolean {
      return getPin(hash).status === 'pinned'
    }

    function setStatus(hash: string, status: AutonomiPinStatus) {
      pins[hash] = { ...getPin(hash), status }
    }

    function markUploading(hash: string) {
      sessionUploads.add(hash)
      setStatus(hash, 'uploading')
    }

    function markInterrupted(hash: string) {
      sessionUploads.delete(hash)
      setStatus(hash, 'interrupted')
    }

    /** Record a successful upload. `cost` is what was actually paid, in ANT. */
    function markPinned(hash: string, address: string, cost?: number) {
      sessionUploads.delete(hash)
      pins[hash] = { status: 'pinned', address, cost, uploadedAt: new Date() }
      hasPublished.value = true
    }

    /**
     * Paid publishes whose storing stalled this session, by torrent hash.
     * Deliberately not part of the store's state (so never persisted): the
     * backend's resume handles die with the process, and a resume offered
     * after a restart could only fail.
     */
    const stalled = reactive<Record<string, { publishId: string; costAnt: number }>>({})

    /** Whether `resume(hash)` can finish a paid publish without paying again. */
    function canResume(hash: string): boolean {
      return hash in stalled
    }

    /**
     * Publishes whose payment started and did not finish, by torrent hash. Not
     * persisted either, for the same reason: the prepared publish they belong
     * to dies with the process.
     */
    const heldPayments = shallowReactive<Record<string, { quote: PublishQuote; hold: PaymentHold }>>({})

    /** Why this torrent's payment is unfinished, or null. While set, it cannot be published afresh. */
    function paymentHold(hash: string): PaymentHold | null {
      return heldPayments[hash]?.hold ?? null
    }

    /**
     * Whether this session is paying for or storing a publish, or holds one
     * that is paid (or may be) and unfinished. A page reload would lose it.
     */
    function hasUnfinishedPublish(): boolean {
      return sessionUploads.size > 0 || Object.keys(stalled).length > 0 || Object.keys(heldPayments).length > 0
    }

    async function runToEnd(hash: string, attempt: () => Promise<PublishOutcome>): Promise<string> {
      if (sessionUploads.has(hash)) throw new Error('This torrent is already being published')
      markUploading(hash)
      try {
        const { address, costAnt } = await attempt()
        delete stalled[hash]
        delete heldPayments[hash]
        markPinned(hash, address, costAnt)
        return address
      } catch (error) {
        if (error instanceof PublishStalledError) stalled[hash] = { publishId: error.publishId, costAnt: error.costAnt }
        else delete stalled[hash]
        if (error instanceof PaymentIncompleteError) heldPayments[hash] = { quote: error.quote, hold: error.hold }
        else delete heldPayments[hash]
        markInterrupted(hash)
        throw error
      }
    }

    /**
     * Run a publish through to a terminal state. Lives in the store rather
     * than the dialog so it survives the dialog closing.
     *
     * Rejects if the publish fails, after marking it `interrupted`; a
     * `PublishStalledError` leaves it resumable (`canResume`), and a
     * `PaymentIncompleteError` leaves the payment on hold (`paymentHold`).
     *
     * Refuses a torrent this session has already paid for, or may have: a
     * second quote would be a second payment.
     */
    async function publish(hash: string, quote: PublishQuote): Promise<string> {
      if (canResume(hash) || paymentHold(hash)) {
        await cancelPublish(quote).catch(() => {})
        throw new Error('This torrent already has an unfinished payment, so a new one was not started')
      }
      return runToEnd(hash, () => completePublish(quote))
    }

    /** Continue a payment on hold: checks what was sent, then pays only what is certainly unpaid. */
    async function continuePayment(hash: string): Promise<string> {
      const held = heldPayments[hash]
      if (!held) throw new Error('No payment to continue for this torrent')
      return runToEnd(hash, () => completePublish(held.quote))
    }

    /** Finish a stalled publish against the payment already made. */
    function resume(hash: string): Promise<string> {
      const s = stalled[hash]
      if (!s) return Promise.reject(new Error('Nothing to resume for this torrent'))
      return runToEnd(hash, () => resumePublish(s.publishId, s.costAnt))
    }

    /**
     * Whether a torrent passes the sidebar Autonomi filter. Called by the
     * torrents store's filter, so it must stay cheap.
     */
    function matchesFilter(torrent: Torrent): boolean {
      const pinned = isPinned(torrent.hash)
      return (autonomiFilter.value.includes('pinned') && pinned) || (autonomiFilter.value.includes('notPinned') && isCompleted(torrent) && !pinned)
    }

    /**
     * An upload does not survive the process, so an entry reading `uploading`
     * that this session did not start must have been stranded by a previous
     * run. Promote those to `interrupted`.
     *
     * Keyed on `sessionUploads` rather than on a run-once flag deliberately:
     * persistence rehydrates asynchronously (`backendStorage` is an HTTP
     * round-trip), so anything that reconciles on a fixed occasion — the
     * first sync, store creation — runs before the persisted entries have
     * arrived and silently never sees them. This form does not care about
     * ordering and stays correct however late hydration lands.
     */
    function reconcileInterrupted() {
      for (const [hash, pin] of Object.entries(pins)) {
        if (pin.status === 'uploading' && !sessionUploads.has(hash)) {
          pins[hash] = { ...pin, status: 'interrupted' }
        }
      }
    }

    /**
     * Represent every completed torrent that has not been seen before.
     * Idempotent, and cheap enough to run on every maindata poll.
     *
     * Entries are deliberately never removed for torrents that have gone from
     * qBittorrent: an Autonomi upload is permanent, so discarding the address
     * would lose the only pointer to content the user has already paid for.
     */
    function syncFromTorrents() {
      reconcileInterrupted()

      for (const torrent of torrentStore.torrents) {
        if (isCompleted(torrent) && !(torrent.hash in pins)) {
          pins[torrent.hash] = { status: 'unpinned' }
        }
      }
    }

    watch(() => torrentStore.torrents, syncFromTorrents, { immediate: true })

    return {
      pins,
      hasPublished,
      autonomiFilter,
      isAutonomiFilterActive,
      pinnedCount,
      notPinnedCount,
      getPin,
      isPinned,
      markUploading,
      markInterrupted,
      markPinned,
      publish,
      canResume,
      resume,
      paymentHold,
      continuePayment,
      hasUnfinishedPublish,
      matchesFilter,
      syncFromTorrents,
      $reset: () => {
        for (const key of Object.keys(pins)) {
          delete pins[key]
        }
        hasPublished.value = false
        autonomiFilter.value = []
        isAutonomiFilterActive.value = true
      }
    }
  },
  {
    persistence: {
      enabled: true,
      storageItems: [
        { storage: localStorage, key: 'autonomiPins', serializer: pinSerializer },
        // The filter is a per-machine view preference; only pin state follows
        // the qBittorrent instance.
        { storage: backendStorage, key: 'autonomiPins', serializer: pinSerializer, includePaths: ['pins', 'hasPublished'] }
      ]
    }
  }
)
