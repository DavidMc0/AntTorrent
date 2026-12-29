import { DashboardDisplayMode, DashboardProperty, propsData } from '@/constants/vuetorrent'
import { createPinia, setActivePinia } from 'pinia'
import { persistencePlugin } from 'pinia-persistence-plugin'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from 'vue'
import { useDashboardStore } from './dashboard'
import { useVueTorrentStore } from './vuetorrent'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => false) }))
vi.mock('vuetify', async original => ({ ...(await original<typeof import('vuetify')>()), useTheme: () => ({ global: { name: { value: '' } } }) }))
vi.mock('vue-i18n', async original => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => true, locale: { value: 'en' } })
}))

const DASHBOARD = 'vuetorrent_dashboard'
const SETTINGS = 'vuetorrent_webuiSettings'

/** A fresh start of the app, reading whatever local storage holds. */
function start() {
  const pinia = createPinia()
  pinia.use(persistencePlugin({ assertStorage: () => {}, storeKeysPrefix: 'vuetorrent', persistenceDefault: false, ensureAsyncStorageUpdateOrder: false }))
  createApp({}).use(pinia)
  setActivePinia(pinia)
  return { dashboard: useDashboardStore(), settings: useVueTorrentStore() }
}

const shownColumns = (store: ReturnType<typeof useVueTorrentStore>) => store.tableProperties.filter(ppt => ppt.active).map(ppt => ppt.name)
const DEFAULT_COLUMNS = ['size', 'progress', 'download_speed', 'upload_speed', 'eta', 'seeds']

describe('default view', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
  })

  it('is the compact table for a new profile', () => {
    const { dashboard, settings } = start()
    expect(dashboard.displayMode).toBe(DashboardDisplayMode.TABLE)
    expect(shownColumns(settings)).toEqual(DEFAULT_COLUMNS)
  })

  it('replaces older saved view preferences, and nothing else', () => {
    const busy = JSON.parse(JSON.stringify(propsData))
    busy[DashboardProperty.SIZE].active = false
    localStorage.setItem(DASHBOARD, JSON.stringify({ displayMode: 'grid' }))
    localStorage.setItem(SETTINGS, JSON.stringify({ paginationSize: 50, _tableProperties: propsData, _busyProperties: busy }))

    const { dashboard, settings } = start()
    expect(dashboard.displayMode).toBe(DashboardDisplayMode.TABLE)
    expect(shownColumns(settings)).toEqual(DEFAULT_COLUMNS)
    expect(settings.paginationSize).toBe(50)
    expect(settings._busyProperties[DashboardProperty.SIZE].active).toBe(false)
  })

  it('does so only once', async () => {
    localStorage.setItem(DASHBOARD, JSON.stringify({ displayMode: 'grid' }))
    localStorage.setItem(SETTINGS, JSON.stringify({ _tableProperties: propsData }))

    const first = start()
    first.dashboard.displayMode = DashboardDisplayMode.LIST
    first.settings.toggleTableProperty(DashboardProperty.RATIO)
    await Promise.resolve()

    const second = start()
    expect(second.dashboard.displayMode).toBe(DashboardDisplayMode.LIST)
    expect(shownColumns(second.settings)).toEqual([...DEFAULT_COLUMNS, 'ratio'])
  })

  it('hides the sidebar statistics once, without touching a view chosen since version 1', async () => {
    const table = JSON.parse(JSON.stringify(propsData))
    localStorage.setItem(DASHBOARD, JSON.stringify({ displayMode: 'grid', viewDefaults: 1 }))
    localStorage.setItem(SETTINGS, JSON.stringify({ _tableProperties: table, showSpeedGraph: true, showSessionStat: true, showAlltimeStat: true, viewDefaults: 1 }))

    const first = start()
    expect(first.dashboard.displayMode).toBe(DashboardDisplayMode.GRID)
    expect(first.settings._tableProperties).toEqual(table)
    expect([first.settings.showSpeedGraph, first.settings.showSessionStat, first.settings.showAlltimeStat]).toEqual([false, false, false])

    first.settings.showSpeedGraph = true
    await Promise.resolve()
    expect(start().settings.showSpeedGraph).toBe(true)
  })
})
