import { cancelPublish, preparePublish, PublishQuote } from '@/autonomi/autonomiService'
import qbit from '@/services/qbit'
import { useAutonomiNetworkStore } from '@/stores/autonomiNetwork'
import { useTorrentStore } from '@/stores/torrents'
import { useWalletStore } from '@/stores/wallet'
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

  const torrent = computed(() => torrentStore.getTorrentByHash(hash))

  const fileCount = ref<number | null>(null)
  const isFolder = ref(false)

  const quote = shallowRef<PublishQuote | null>(null)
  const isQuoting = ref(false)
  const quoteError = ref<string | null>(null)
  /** Kept for the template's retry affordance. */
  const quoteFailed = computed(() => quoteError.value !== null)

  const insufficientBalance = computed(() => quote.value !== null && walletStore.antBalance !== null && quote.value.costAnt > walletStore.antBalance)

  async function fetchFiles() {
    try {
      const files = await qbit.getTorrentFiles(hash)
      fileCount.value = files.length
      // A single-file torrent's content_path is the file itself; anything
      // else is a directory, even if it holds only one file.
      isFolder.value = files.length > 1 || files.some(f => f.name.includes('/'))
    } catch {
      fileCount.value = null
    }
  }

  async function fetchQuote() {
    if (!torrent.value || isQuoting.value) return
    await release()
    isQuoting.value = true
    quoteError.value = null
    try {
      quote.value = await preparePublish(torrent.value)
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

  return { torrent, fileCount, isFolder, quote, isQuoting, quoteError, quoteFailed, insufficientBalance, fetchQuote, release, take }
}
