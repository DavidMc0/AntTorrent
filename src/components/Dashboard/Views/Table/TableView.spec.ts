import { SortOptions } from '@/constants/qbit'
import { DashboardProperty, sortOptionOf } from '@/constants/vuetorrent'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import MockProvider from '@/services/qbit/MockProvider'
import { useMaindataStore, useTorrentStore } from '@/stores'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TableView from './TableView.vue'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => false) }))

describe('TableView headers', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('sort by their column, and reverse on a second click', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const wrapper = mount(TableView, { props: { paginatedTorrents: [] }, global: { plugins: [pinia, i18n, vuetify] } })
    const refresh = vi.spyOn(useMaindataStore(), 'updateMaindata').mockResolvedValue()
    const torrents = useTorrentStore()

    const headers = wrapper.findAll('th button')
    expect(headers.map(header => header.text())).toEqual(['Name', 'Size', 'Progress', 'Down', 'Up', 'Time left', 'Seeds'])
    expect(wrapper.find('th[aria-sort]').exists()).toBe(false)

    await headers[3].trigger('click')
    expect(torrents.getTorrentsPayload).toEqual({ sort: SortOptions.DLSPEED, reverse: false })
    expect(wrapper.find('th[aria-sort="ascending"]').text()).toBe('Down')

    await headers[3].trigger('click')
    expect(torrents.getTorrentsPayload).toEqual({ sort: SortOptions.DLSPEED, reverse: true })
    expect(wrapper.find('th[aria-sort="descending"]').text()).toBe('Down')

    await headers[0].trigger('click')
    expect(torrents.getTorrentsPayload).toEqual({ sort: SortOptions.NAME, reverse: false })
    expect(refresh).toHaveBeenCalledTimes(3)
  })

  it('only use sort options that exist', () => {
    const options = Object.values(SortOptions)
    for (const property of Object.values(DashboardProperty)) {
      const option = sortOptionOf(property)
      if (option !== null) expect(options, property).toContain(option)
    }
  })
})

it('rows can be focused, open with Enter, and have a selectable name', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  const pinia = createPinia()
  setActivePinia(pinia)
  const torrent = { hash: 'aaa', name: 'Sintel', state: 'uploading' } as any
  const wrapper = mount(TableView, { props: { paginatedTorrents: [torrent] }, global: { plugins: [pinia, i18n, vuetify], stubs: ['TableTorrent'] } })
  const row = wrapper.find('tbody tr')
  expect(row.attributes('tabindex')).toBe('0')
  await row.trigger('keydown', { key: 'Enter' })
  expect(wrapper.emitted('onTorrentOpen')).toEqual([[torrent]])
  expect(row.find('.text-select').text()).toBe('Sintel')
})

it('the demo sorts like qBittorrent does', async () => {
  const sizes = (await MockProvider.getInstance().getTorrents({ sort: SortOptions.SIZE, reverse: true })).map(torrent => torrent.size)
  expect(sizes).toEqual([...sizes].sort((a, b) => b - a))
})
