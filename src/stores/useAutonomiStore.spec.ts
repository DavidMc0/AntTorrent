import * as service from '@/autonomi/autonomiService'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useTorrentStore } from './torrents'
import { useAutonomiStore } from './useAutonomiStore'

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
  })
})
