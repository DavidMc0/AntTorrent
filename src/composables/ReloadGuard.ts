import { useAutonomiStore } from '@/stores/useAutonomiStore'
import { isTauri } from '@tauri-apps/api/core'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue3-toastify'

/** What the user was doing when the reload was held back; each has its own message. */
type ReloadCause = 'saved' | 'import' | 'reset' | 'shortcut'

/**
 * AntTorrent: keep the page alive while a publish is being paid for or stored,
 * or is paid and unfinished. Its payment state lives in this page, so a reload
 * would lose track of money already spent.
 *
 * Every reload in the app goes through here. In a plain browser nothing real
 * is ever paid, so reloads are never held back there.
 */
export function useReloadGuard() {
  const { t } = useI18n()
  const autonomiStore = useAutonomiStore()

  /** Whether a reload would be unsafe now. If so, tells the user why. */
  function holdReload(cause: ReloadCause): boolean {
    if (!isTauri() || !autonomiStore.hasUnfinishedPublish()) return false
    toast.warning(t(`autonomi.reload.${cause}`), { toastId: `reload-${cause}`, autoClose: 10_000 })
    return true
  }

  /** Reload the page, unless that is unsafe. */
  function reload(cause: ReloadCause) {
    if (!holdReload(cause)) location.reload()
  }

  /** WebView2 keeps the browser's reload keys, so they need holding back too. */
  function onKeydown(event: KeyboardEvent) {
    const isReload = event.key === 'F5' || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r')
    if (isReload && holdReload('shortcut')) event.preventDefault()
  }

  return { holdReload, reload, onKeydown }
}
