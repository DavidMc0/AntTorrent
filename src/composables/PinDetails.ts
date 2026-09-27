import { getQuote } from '@/autonomi/autonomiService'
import qbit from '@/services/qbit'
import { useTorrentStore } from '@/stores/torrents'
import { useWalletStore } from '@/stores/wallet'
import { computed, ref, watch } from 'vue'

/**
 * What the Upload and Publish dialogs both show before asking for
 * confirmation: the torrent, whether it is a file or a folder, its file count,
 * and a live cost estimate checked against the wallet balance.
 *
 * The quote is fetched only once a wallet is connected, and refetched if the
 * wallet reconnects — so the §3.5 "connect first, then the flow resumes"
 * behaviour falls out of the watcher rather than needing its own step.
 */
export function usePinDetails(hash: string) {
  const torrentStore = useTorrentStore()
  const walletStore = useWalletStore()

  const torrent = computed(() => torrentStore.getTorrentByHash(hash))

  const fileCount = ref<number | null>(null)
  const isFolder = ref(false)

  const quote = ref<number | null>(null)
  const isQuoting = ref(false)
  const quoteFailed = ref(false)

  const insufficientBalance = computed(() => quote.value !== null && walletStore.antBalance !== null && quote.value > walletStore.antBalance)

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
    if (!torrent.value) return
    isQuoting.value = true
    quoteFailed.value = false
    quote.value = null
    try {
      quote.value = await getQuote(torrent.value.content_path)
    } catch {
      quoteFailed.value = true
    } finally {
      isQuoting.value = false
    }
  }

  fetchFiles()
  watch(
    () => walletStore.isConnected,
    connected => {
      if (connected) fetchQuote()
    },
    { immediate: true }
  )

  return { torrent, fileCount, isFolder, quote, isQuoting, quoteFailed, insufficientBalance, fetchQuote }
}
