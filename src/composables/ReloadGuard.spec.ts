import * as service from '@/autonomi/autonomiService'
import { useAutonomiStore } from '@/stores/useAutonomiStore'
import { isTauri } from '@tauri-apps/api/core'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'vue3-toastify'
import { useReloadGuard } from './ReloadGuard'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => true) }))
vi.mock('vue-i18n', async original => ({ ...(await original<typeof import('vue-i18n')>()), useI18n: () => ({ t: (key: string) => key }) }))

const quote = { id: 'q', costAnt: 1, costIsUpperBound: false, payments: 1, isFolder: false, address: 'ab'.repeat(32), raw: null }
const reload = vi.fn()

/** Leave the store with a publish that ended in `error`. */
async function endWith(error: Error) {
  vi.spyOn(service, 'completePublish').mockRejectedValue(error)
  await useAutonomiStore()
    .publish('aaa', quote)
    .catch(() => {})
}

describe('useReloadGuard', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.mocked(isTauri).mockReturnValue(true)
    vi.stubGlobal('location', { reload })
    vi.spyOn(toast, 'warning').mockReturnValue('id')
    reload.mockClear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function expectBlocked() {
    useReloadGuard().reload('saved')
    expect(reload).not.toHaveBeenCalled()
    expect(toast.warning).toHaveBeenCalledWith('autonomi.reload.saved', expect.anything())
  }

  function expectAllowed() {
    useReloadGuard().reload('saved')
    expect(reload).toHaveBeenCalledOnce()
    expect(toast.warning).not.toHaveBeenCalled()
  }

  it('reloads when no publish is running', expectAllowed)

  it('blocks while a publish is paying or storing, and allows it once done', async () => {
    let finish!: (outcome: service.PublishOutcome) => void
    vi.spyOn(service, 'completePublish').mockReturnValue(new Promise(resolve => (finish = resolve)))
    const publishing = useAutonomiStore().publish('aaa', quote)
    expectBlocked()

    finish({ address: quote.address, costAnt: 1 })
    await publishing
    vi.mocked(toast.warning).mockClear()
    expectAllowed()
  })

  it('blocks while a paid publish is stalled', async () => {
    await endWith(new service.PublishStalledError('pub-1', 1, 'short'))
    expectBlocked()
  })

  it.each(['partial', 'unknown', 'unconfirmable'] as const)('blocks while a payment is %s', async hold => {
    await endWith(new service.PaymentIncompleteError(quote, hold, 'x'))
    expectBlocked()
  })

  it('allows it after a publish that certainly paid nothing', async () => {
    await endWith(new Error('Payment failed: rejected'))
    expectAllowed()
  })

  it('never blocks in a plain browser, where nothing real is paid', async () => {
    vi.mocked(isTauri).mockReturnValue(false)
    await endWith(new service.PublishStalledError('pub-1', 1, 'short'))
    expectAllowed()
  })

  it('stops the reload keys only while it matters', async () => {
    const press = (init: KeyboardEventInit) => {
      const event = new KeyboardEvent('keydown', { cancelable: true, ...init })
      useReloadGuard().onKeydown(event)
      return event.defaultPrevented
    }
    expect(press({ key: 'F5' })).toBe(false)
    await endWith(new service.PublishStalledError('pub-1', 1, 'short'))
    expect(press({ key: 'F5' })).toBe(true)
    expect(press({ key: 'R', ctrlKey: true, shiftKey: true })).toBe(true)
    expect(press({ key: 'r' })).toBe(false)
  })
})
