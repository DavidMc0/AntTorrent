import * as service from '@/autonomi/autonomiService'
import pinia from '@/plugins/pinia'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { useTorrentStore } from './torrents'
import { clearLocalSettings, useAutonomiStore } from './useAutonomiStore'

function torrent(hash: string, progress: number) {
  return { hash, progress, name: hash, state: 'stalledUP', category: '', tags: [], tracker: '' } as any
}

describe('useAutonomiStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('represents completed torrents as unpinned, ignoring incomplete ones', async () => {
    const torrents = useTorrentStore()
    const autonomi = useAutonomiStore()
    torrents.torrents = [torrent('aaa', 1), torrent('bbb', 0.5)]
    await nextTick()

    expect(autonomi.getPin('aaa').status).toBe('unpinned')
    expect('bbb' in autonomi.pins).toBe(false)
    expect(autonomi.getPin('bbb').status).toBe('unpinned')
  })

  it('records a successful pin and counts it', async () => {
    const torrents = useTorrentStore()
    const autonomi = useAutonomiStore()
    torrents.torrents = [torrent('aaa', 1)]
    await nextTick()

    autonomi.markUploading('aaa')
    expect(autonomi.getPin('aaa').status).toBe('uploading')

    autonomi.markPinned('aaa', 'deadbeef', 0.05)
    expect(autonomi.pinnedCount).toBe(1)
    expect(autonomi.getPin('aaa').address).toBe('deadbeef')
    expect(autonomi.getPin('aaa').cost).toBe(0.05)
    expect(autonomi.getPin('aaa').uploadedAt).toBeInstanceOf(Date)
  })

  it('does not overwrite an existing pin when torrents re-sync', async () => {
    const torrents = useTorrentStore()
    const autonomi = useAutonomiStore()
    torrents.torrents = [torrent('aaa', 1)]
    await nextTick()
    autonomi.markPinned('aaa', 'deadbeef')

    torrents.torrents = [torrent('aaa', 1), torrent('ccc', 1)]
    await nextTick()

    expect(autonomi.getPin('aaa').status).toBe('pinned')
    expect(autonomi.getPin('ccc').status).toBe('unpinned')
  })

  it('promotes a stale uploading entry to interrupted on first sync', async () => {
    const autonomi = useAutonomiStore()
    autonomi.pins['aaa'] = { status: 'uploading' }

    autonomi.syncFromTorrents()
    expect(autonomi.getPin('aaa').status).toBe('interrupted')
  })

  it('keeps entries for torrents removed from qBittorrent', async () => {
    const torrents = useTorrentStore()
    const autonomi = useAutonomiStore()
    torrents.torrents = [torrent('aaa', 1)]
    await nextTick()
    autonomi.markPinned('aaa', 'deadbeef')

    torrents.torrents = []
    await nextTick()

    expect(autonomi.getPin('aaa').address).toBe('deadbeef')
  })
})

describe('useAutonomiStore — Phase 5', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('publishes through to pinned and records the first publish', async () => {
    const torrents = useTorrentStore()
    const autonomi = useAutonomiStore()
    torrents.torrents = [torrent('aaa', 1)]
    await nextTick()
    expect(autonomi.hasPublished).toBe(false)

    const publishing = autonomi.publish('aaa', { id: 'q', costAnt: 0.05, costIsUpperBound: false, payments: 1, isFolder: false, address: 'ab'.repeat(32), raw: null })
    expect(autonomi.getPin('aaa').status).toBe('uploading')

    await vi.runAllTimersAsync()
    await publishing

    expect(autonomi.getPin('aaa').status).toBe('pinned')
    expect(autonomi.getPin('aaa').address).toBe('ab'.repeat(32))
    expect(autonomi.getPin('aaa').cost).toBe(0.05)
    expect(autonomi.hasPublished).toBe(true)
  })

  it('filters the transfer list by pin state', async () => {
    const torrents = useTorrentStore()
    const autonomi = useAutonomiStore()
    torrents.torrents = [torrent('aaa', 1), torrent('bbb', 1), torrent('ccc', 0.5)]
    await nextTick()
    autonomi.markPinned('aaa', 'deadbeef')

    expect(torrents.filteredTorrents.map(t => t.hash)).toEqual(['aaa', 'bbb', 'ccc'])

    autonomi.autonomiFilter = ['pinned']
    expect(torrents.filteredTorrents.map(t => t.hash)).toEqual(['aaa'])

    autonomi.autonomiFilter = ['notPinned']
    expect(torrents.filteredTorrents.map(t => t.hash)).toEqual(['bbb'])

    autonomi.isAutonomiFilterActive = false
    expect(torrents.filteredTorrents.map(t => t.hash)).toEqual(['aaa', 'bbb', 'ccc'])

    expect(autonomi.pinnedCount).toBe(1)
    expect(autonomi.notPinnedCount).toBe(1)
  })
})

describe('useAutonomiStore — stalled publishes (Phase 6)', () => {
  const quote = { id: 'q', costAnt: 0.3, costIsUpperBound: false, payments: 1, isFolder: false, address: 'cd'.repeat(32), raw: null }

  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps a stalled publish resumable, then finishes it at the cost already paid', async () => {
    useTorrentStore().torrents = [torrent('aaa', 1)]
    const autonomi = useAutonomiStore()
    await nextTick()
    vi.spyOn(service, 'completePublish').mockRejectedValue(new service.PublishStalledError('pub-1', 0.3, '2 of 5 chunks stored'))
    const resume = vi.spyOn(service, 'resumePublish').mockResolvedValue({ address: 'cd'.repeat(32), costAnt: 0.3 })

    await expect(autonomi.publish('aaa', quote)).rejects.toBeInstanceOf(service.PublishStalledError)
    expect(autonomi.getPin('aaa').status).toBe('interrupted')
    expect(autonomi.canResume('aaa')).toBe(true)
    // Never persisted: the backend's resume handle dies with the process.
    expect(JSON.stringify(autonomi.$state)).not.toContain('pub-1')

    await autonomi.resume('aaa')
    expect(resume).toHaveBeenCalledWith('pub-1', 0.3)
    expect(autonomi.getPin('aaa').status).toBe('pinned')
    expect(autonomi.getPin('aaa').cost).toBe(0.3)
    expect(autonomi.canResume('aaa')).toBe(false)
  })

  it('drops the resume offer when finishing fails outright', async () => {
    useTorrentStore().torrents = [torrent('aaa', 1)]
    const autonomi = useAutonomiStore()
    await nextTick()
    vi.spyOn(service, 'completePublish').mockRejectedValue(new service.PublishStalledError('pub-1', 0.3, 'short'))
    vi.spyOn(service, 'resumePublish').mockRejectedValue(new Error('Nothing to resume for this publish'))

    await expect(autonomi.publish('aaa', quote)).rejects.toThrow()
    await expect(autonomi.resume('aaa')).rejects.toThrow('Nothing to resume')
    expect(autonomi.getPin('aaa').status).toBe('interrupted')
    expect(autonomi.canResume('aaa')).toBe(false)
  })

  it('a plain failure is not resumable', async () => {
    useTorrentStore().torrents = [torrent('aaa', 1)]
    const autonomi = useAutonomiStore()
    await nextTick()
    vi.spyOn(service, 'completePublish').mockRejectedValue(new Error('Payment failed: user rejected'))

    await expect(autonomi.publish('aaa', quote)).rejects.toThrow('Payment failed')
    expect(autonomi.canResume('aaa')).toBe(false)
    await expect(autonomi.resume('aaa')).rejects.toThrow('Nothing to resume')
    // Nothing was paid, so it can simply be published again.
    expect(autonomi.paymentHold('aaa')).toBeNull()
  })
})

describe('useAutonomiStore — unfinished payments', () => {
  const quote = (id: string) => ({ id, costAnt: 2, costIsUpperBound: false, payments: 2, isFolder: false, address: 'cd'.repeat(32), raw: null })

  beforeEach(() => {
    setActivePinia(createPinia())
  })
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it.each(['partial', 'unknown', 'unconfirmable'] as const)('refuses a fresh publish while a payment is %s', async hold => {
    const autonomi = useAutonomiStore()
    const complete = vi.spyOn(service, 'completePublish').mockRejectedValue(new service.PaymentIncompleteError(quote('first'), hold, 'x'))
    const cancel = vi.spyOn(service, 'cancelPublish').mockResolvedValue()
    await expect(autonomi.publish('aaa', quote('first'))).rejects.toThrow()
    expect(autonomi.paymentHold('aaa')).toBe(hold)
    expect(autonomi.getPin('aaa').status).toBe('interrupted')
    // Like a stall, it dies with the process, so it is never persisted.
    expect(JSON.stringify(autonomi.$state)).not.toContain('first')

    await expect(autonomi.publish('aaa', quote('second'))).rejects.toThrow('unfinished payment')
    expect(complete).toHaveBeenCalledTimes(1)
    // Only the new, unpaid quote is released.
    expect(cancel.mock.calls.map(([q]) => q.id)).toEqual(['second'])
    expect(autonomi.paymentHold('aaa')).toBe(hold)
  })

  it('continues with the same quote, through to published', async () => {
    const autonomi = useAutonomiStore()
    const complete = vi
      .spyOn(service, 'completePublish')
      .mockRejectedValueOnce(new service.PaymentIncompleteError(quote('first'), 'partial', 'x'))
      .mockResolvedValueOnce({ address: 'cd'.repeat(32), costAnt: 2 })
    await expect(autonomi.publish('aaa', quote('first'))).rejects.toThrow()

    await autonomi.continuePayment('aaa')
    expect(complete.mock.calls[1][0].id).toBe('first')
    expect(autonomi.getPin('aaa').status).toBe('pinned')
    expect(autonomi.getPin('aaa').cost).toBe(2)
    expect(autonomi.paymentHold('aaa')).toBeNull()
    expect(autonomi.hasUnfinishedPublish()).toBe(false)
  })

  it('refuses a fresh publish of a stalled one, which is already paid', async () => {
    const autonomi = useAutonomiStore()
    vi.spyOn(service, 'completePublish').mockRejectedValue(new service.PublishStalledError('pub-1', 2, 'short'))
    await expect(autonomi.publish('aaa', quote('first'))).rejects.toThrow('short')
    await expect(autonomi.publish('aaa', quote('second'))).rejects.toThrow('unfinished payment')
    expect(autonomi.canResume('aaa')).toBe(true)
  })

  it('does not pay twice when asked to continue twice at once', async () => {
    const autonomi = useAutonomiStore()
    const complete = vi.spyOn(service, 'completePublish').mockRejectedValueOnce(new service.PaymentIncompleteError(quote('first'), 'partial', 'x'))
    await expect(autonomi.publish('aaa', quote('first'))).rejects.toThrow()

    complete.mockReturnValue(new Promise(() => {}))
    void autonomi.continuePayment('aaa')
    await expect(autonomi.continuePayment('aaa')).rejects.toThrow('already being published')
    expect(complete).toHaveBeenCalledTimes(2)
  })
})

describe('clearLocalSettings', () => {
  const KEY = 'vuetorrent_autonomiPins'
  afterEach(() => localStorage.clear())

  it('clears settings but keeps the publish records', () => {
    const pins = { aaa: { status: 'pinned', address: 'deadbeef', cost: 0.5 }, bbb: { status: 'interrupted' } }
    localStorage.setItem(KEY, JSON.stringify({ pins, hasPublished: true, autonomiFilter: ['pinned'], isAutonomiFilterActive: true }))
    localStorage.setItem('vuetorrent_webuiSettings', '{}')
    sessionStorage.setItem('vuetorrent_navbar', '{}')

    clearLocalSettings()
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ pins, hasPublished: true })
    expect(localStorage).toHaveLength(1)
    expect(sessionStorage).toHaveLength(0)
  })

  it('uses the key the store is really saved under', async () => {
    const app = createApp({})
    app.use(pinia)
    setActivePinia(pinia)
    useAutonomiStore().markPinned('aaa', 'deadbeef')
    await vi.waitFor(() => expect(localStorage.getItem(KEY)).toContain('deadbeef'))
  })

  it('keeps records it cannot read, and invents none', () => {
    localStorage.setItem(KEY, 'not json')
    clearLocalSettings()
    expect(localStorage.getItem(KEY)).toBe('not json')

    localStorage.clear()
    clearLocalSettings()
    expect(localStorage).toHaveLength(0)
  })
})
