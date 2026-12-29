import { TorrentState } from '@/constants/qbit'
import { TorrentStatus } from '@/constants/vuetorrent'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useTorrentStore } from './torrents'
import { useAutonomiStore } from './useAutonomiStore'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => false) }))

describe('sidebar status filter', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTorrentStore().torrents = [TorrentState.UPLOADING, TorrentState.STALLED_UP, TorrentState.PAUSED_UP].map(state => ({ hash: state, name: state, state }) as any)
  })

  it('finds every qBittorrent state behind a plain status', () => {
    const store = useTorrentStore()
    store.statusGroups = [TorrentStatus.SEEDING]
    expect(store.filteredTorrents.map(t => t.hash)).toEqual([TorrentState.UPLOADING, TorrentState.STALLED_UP])
    expect(store.statusGroups).toEqual([TorrentStatus.SEEDING])
    expect(store.statusFilterName).toBe(TorrentStatus.SEEDING)

    store.statusGroups = [TorrentStatus.SEEDING, TorrentStatus.PAUSED]
    expect(store.filteredTorrents).toHaveLength(3)
    expect(store.statusFilterName).toBeNull()
  })

  it('keeps applying a raw state saved by an older version', () => {
    const store = useTorrentStore()
    store.statusFilter = [TorrentState.STALLED_UP]
    expect(store.filteredTorrents.map(t => t.hash)).toEqual([TorrentState.STALLED_UP])
    expect(store.statusGroups).toEqual([])
    expect(store.statusFilterName).toBeNull()
  })

  it('clears every filter at once', () => {
    const store = useTorrentStore()
    store.statusGroups = [TorrentStatus.ATTENTION]
    store.textFilter = 'x'
    store.categoryFilter = ['c']
    store.tagFilter = [null]
    store.trackerFilter = ['t']
    useAutonomiStore().autonomiFilter = ['pinned']
    expect(store.filteredTorrents).toHaveLength(0)
    store.clearFilters()
    expect(store.filteredTorrents).toHaveLength(3)
  })
})
