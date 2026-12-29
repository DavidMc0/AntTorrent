import { cancelPublish, preparePublish, PublishQuote } from '@/autonomi/autonomiService'
import qbit from '@/services/qbit'
import { useAutonomiNetworkStore } from '@/stores/autonomiNetwork'
import { useTorrentStore } from '@/stores/torrents'
import { useAutonomiStore } from '@/stores/useAutonomiStore'
import { useWalletStore } from '@/stores/wallet'
import type { TorrentFile } from '@/types/qbit/models'
import { computed, ref, shallowRef, watch } from 'vue'

/**
 * What the Publish dialog shows before asking for confirmation: the torrent,
 * whether it is a file or a folder, its file count, and a live quote checked
 * against the wallet balance.
 *
 * The quote is a *prepared* publish (see `autonomiService.preparePublish`):
 * Rust has already encrypted and quoted the content. It is prepared only once
 * both a wallet and the Autonomi network are available, and re-prepared if
 * either comes back — so §3.5's "connect first, then the flow resumes" falls
 * out of the watcher. Call `release()` if the dialog closes without paying.
 */
export function usePinDetails(hash: string) {
  const torrentStore = useTorrentStore()
  const walletStore = useWalletStore()
  const networkStore = useAutonomiNetworkStore()
  const autonomiStore = useAutonomiStore()

  const torrent = computed(() => torrentStore.getTorrentByHash(hash))

  /** Already paid for, or perhaps paid for, this session: a new quote could be paid twice. */
  const hasUnfinishedPayment = computed(() => autonomiStore.canResume(hash) || autonomiStore.paymentHold(hash) !== null)

  const fileCount = ref<number | null>(null)
  const isFolder = ref(false)

  const quote = shallowRef<PublishQuote | null>(null)
  const isQuoting = ref(false)
  const quoteError = ref<string | null>(null)
  /** Kept for the template's retry affordance. */
  const quoteFailed = computed(() => quoteError.value !== null)

  const insufficientBalance = computed(() => quote.value !== null && walletStore.antBalance !== null && quote.value.costAnt > walletStore.antBalance)

  /** The torrent's file list, fetched once; the publish is laid out from it. */
  let files: Promise<TorrentFile[]> | null = null

  async function fetchFiles() {
    files = qbit.getTorrentFiles(hash)
    try {
      const list = await files
      fileCount.value = list.length
      // A single-file torrent's content_path is the file itself; anything
      // else is a directory, even if it holds only one file.
      isFolder.value = list.length > 1 || list.some(f => f.name.includes('/'))
    } catch {
      fileCount.value = null
      files = null
    }
  }

  async function fetchQuote() {
    if (!torrent.value || isQuoting.value || hasUnfinishedPayment.value) return
    await release()
    isQuoting.value = true
    quoteError.value = null
    try {
      if (!files) fetchFiles()
      // The publish carries the torrent's metadata (spec §6.0 R1); Rust
      // strips the trackers from qBittorrent's export.
      const exported = await qbit.exportTorrent(hash)
      quote.value = await preparePublish(torrent.value, await files!, exported)
    } catch (error) {
      quoteError.value = error instanceof Error ? error.message : String(error)
    } finally {
      isQuoting.value = false
    }
  }

  /** Free a prepared publish that will not be paid for. */
  async function release() {
    const prepared = quote.value
    quote.value = null
    if (prepared) await cancelPublish(prepared).catch(() => {})
  }

  /** Hand the quote over to be paid; after this, `release()` leaves it alone. */
  function take(): PublishQuote | null {
    const prepared = quote.value
    quote.value = null
    return prepared
  }

  fetchFiles()
  watch(
    () => walletStore.isConnected && networkStore.isConnected,
    ready => {
      if (ready) fetchQuote()
    },
    { immediate: true }
  )

  return { torrent, hasUnfinishedPayment, fileCount, isFolder, quote, isQuoting, quoteError, quoteFailed, insufficientBalance, fetchQuote, release, take }
}
