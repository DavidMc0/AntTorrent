import { PublishQuote, PublishStalledError } from '@/autonomi/autonomiService'
import { useAutonomiStore } from '@/stores'
import { useI18n } from 'vue-i18n'
import { toast } from 'vue3-toastify'

/**
 * AntTorrent: start or finish a publish and report the outcome as a toast.
 * Shared by the Publish dialog, the badge and the detail tab so the three
 * never word a stalled (already paid) publish differently.
 */
export function usePublishRunner() {
  const { t } = useI18n()
  const autonomiStore = useAutonomiStore()

  function report(run: Promise<string>, name: string) {
    run
      .then(() => toast.success(t('autonomi.toast.published', { name })))
      .catch(error => {
        const message = error instanceof Error ? error.message : String(error)
        const key = error instanceof PublishStalledError ? 'autonomi.toast.stalled' : 'autonomi.toast.failed'
        toast.error(t(key, { name, error: message }), { autoClose: false })
      })
  }

  return {
    /** Pay and store; resolves in the background. */
    publish: (hash: string, name: string, quote: PublishQuote) => report(autonomiStore.publish(hash, quote), name),
    /** Finish a stalled publish against the payment already made. */
    resume: (hash: string, name: string) => report(autonomiStore.resume(hash), name)
  }
}
