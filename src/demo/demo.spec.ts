import { PieceState } from '@/constants/qbit'
import MockProvider from '@/services/qbit/MockProvider'
import { useAutonomiStore } from '@/stores/useAutonomiStore'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { seedAutonomiStates } from './autonomi'
import { DEMO_HASHES } from './torrents'

const mock = MockProvider.getInstance()

describe('demo torrents', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('are the same whenever they are asked for', async () => {
    const snapshot = async () =>
      JSON.stringify([
        await mock.getMaindata(3),
        await mock.getTorrents(),
        await mock.getLogs(),
        ...(await Promise.all(
          Object.values(DEMO_HASHES).map(async hash => [
            await mock.getTorrentProperties(hash),
            await mock.getTorrentFiles(hash),
            await mock.getTorrentTrackers(hash),
            await mock.getTorrentPieceStates(hash),
            await mock.syncTorrentPeers(hash)
          ])
        ))
      ])

    vi.useFakeTimers({ now: new Date('2026-01-01') })
    const first = await snapshot()
    vi.setSystemTime(new Date('2031-07-15'))
    expect(await snapshot()).toBe(first)
  })

  it('add up', async () => {
    const torrents = await mock.getTorrents()
    expect(torrents.map(t => t.hash).sort()).toEqual(Object.values(DEMO_HASHES).sort())

    for (const torrent of torrents) {
      const files = await mock.getTorrentFiles(torrent.hash)
      const pieces = await mock.getTorrentPieceStates(torrent.hash)
      const properties = await mock.getTorrentProperties(torrent.hash)

      expect(files.reduce((sum, file) => sum + file.size, 0)).toBe(torrent.size)
      expect(torrent.completed + torrent.amount_left).toBe(torrent.size)
      expect(properties.pieces_num).toBe(pieces.length)
      if (files.length) {
        expect(files.at(-1)!.piece_range[1]).toBe(pieces.length - 1)
        // The piece bar should roughly agree with the percentage beside it.
        const have = pieces.filter(state => state === PieceState.DOWNLOADED).length
        expect(Math.abs(have / pieces.length - torrent.progress)).toBeLessThan(0.05)
      }
    }
  })
})

describe('demo Autonomi states', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('cover every state the app can show', async () => {
    await seedAutonomiStates()
    const store = useAutonomiStore()
    const status = (name: keyof typeof DEMO_HASHES) => store.getPin(DEMO_HASHES[name]).status

    expect(status('sintel')).toBe('pinned')
    expect(status('bigBuckBunny')).toBe('uploading')
    expect(status('tearsOfSteel')).toBe('interrupted')
    expect(store.canResume(DEMO_HASHES.tearsOfSteel)).toBe(true)
    expect(status('cosmosLaundromat')).toBe('interrupted')
    expect(store.canResume(DEMO_HASHES.cosmosLaundromat)).toBe(false)
    expect(status('sherlockHolmes')).toBe('interrupted')
    expect(store.canResume(DEMO_HASHES.sherlockHolmes)).toBe(false)
    expect(status('ubuntu')).toBe('unpinned')
    expect(store.hasPublished).toBe(false)
  })
})
