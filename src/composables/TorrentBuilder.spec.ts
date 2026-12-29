import { TorrentState } from '@/constants/qbit'
import { demoTorrents } from '@/demo/torrents'
import i18n from '@/plugins/i18n'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useTorrentBuilder } from './TorrentBuilder'

vi.mock('vue-i18n', async original => ({ ...(await original<typeof import('vue-i18n')>()), useI18n: () => i18n.global }))

const build = (state: string) => useTorrentBuilder().buildFromQbit({ ...demoTorrents()[0], state: state as TorrentState })

describe('torrent status', () => {
  afterEach(() => {
    i18n.global.locale.value = 'en'
  })

  it.each([
    ['downloading', 'Downloading'],
    ['forcedDL', 'Downloading'],
    ['metaDL', 'Downloading'],
    ['stalledDL', 'Waiting for peers'],
    ['uploading', 'Seeding'],
    ['stalledUP', 'Seeding'],
    ['pausedDL', 'Paused'],
    ['stoppedDL', 'Paused'],
    ['stoppedUP', 'Paused'],
    ['queuedUP', 'Queued'],
    ['checkingResumeData', 'Checking'],
    ['missingFiles', 'Needs attention'],
    ['somethingNew', 'Needs attention']
  ])('calls %s "%s", and keeps the raw state in the tooltip', (state, label) => {
    const torrent = build(state)
    expect(torrent.stateString).toBe(label)
    expect(torrent.stateTooltip).toBe(`qBittorrent state: ${state}`)
  })

  it('has at most seven labels', () => {
    expect(new Set(Object.values(TorrentState).map(state => build(state).stateString)).size).toBe(7)
  })

  it("maps qBittorrent 5's stopped states to the ones that have colours and filters", () => {
    expect(build('stoppedDL').state).toBe(TorrentState.PAUSED_DL)
    expect(build('stoppedUP').state).toBe(TorrentState.PAUSED_UP)
  })

  it("falls back to VueTorrent's own translation in other languages", () => {
    i18n.global.locale.value = 'fr'
    expect(build('downloading').stateString).toBe(i18n.global.t('torrent.state.downloading'))
  })
})
