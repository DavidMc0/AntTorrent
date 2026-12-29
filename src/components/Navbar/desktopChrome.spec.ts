import WalletButton from '@/components/Autonomi/WalletButton.vue'
import General from '@/components/Settings/VueTorrent/General.vue'
import Settings from '@/pages/Settings.vue'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import { useWalletStore } from '@/stores'
import { isTauri } from '@tauri-apps/api/core'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Component } from 'vue'
import { useRouter } from 'vue-router'
import BottomActions from './SideWidgets/BottomActions.vue'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => false) }))
vi.mock('@/services/qbit', () => ({ default: { getVersion: async () => 'v5.2.2' } }))

const route = { params: {} as Record<string, string> }

function show(component: Component, stubs: string[] = []) {
  return mount(component, { global: { plugins: [i18n, vuetify], stubs } })
}
const settingsPages = ['VGeneral', 'VTorrentCardGrid', 'VTorrentCardList', 'VTorrentCardTable', 'Behavior', 'WebUI']

describe.each([
  ['the desktop app', true],
  ['a browser', false]
])('in %s', (_, desktop) => {
  beforeEach(() => {
    vi.mocked(isTauri).mockReturnValue(desktop)
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.mocked(useRouter).mockReturnValue({ currentRoute: { value: route }, push: vi.fn() } as any)
    route.params = {}
    setActivePinia(createPinia())
  })
  afterEach(() => vi.unstubAllGlobals())

  it(`${desktop ? 'hides' : 'shows'} Log out`, () => {
    expect(show(BottomActions).find('[aria-label="Logout"]').exists()).toBe(!desktop)
  })

  it(`${desktop ? 'hides' : 'shows'} the WebUI tab, and names the first one Appearance`, async () => {
    const tabs = show(Settings, settingsPages)
      .findAll('.v-tab')
      .map(tab => tab.text())
    expect(tabs[0]).toBe('Appearance')
    expect(tabs).not.toContain('VueTorrent')
    expect(tabs.includes('WebUI')).toBe(!desktop)
  })

  it(`${desktop ? 'does not follow' : 'follows'} a link to the WebUI tab`, async () => {
    route.params = { tab: 'webui' }
    const wrapper = show(Settings, settingsPages)
    await flushPromises()
    expect(wrapper.find('.v-tab--selected').text()).toBe(desktop ? 'Appearance' : 'WebUI')
  })

  it(`${desktop ? 'hides' : 'shows'} Backend URL`, () => {
    expect(show(General).text().includes('Backend URL')).toBe(!desktop)
  })
})

it('shows the wallet button only while a wallet is connected', async () => {
  setActivePinia(createPinia())
  const wrapper = show(WalletButton)
  expect(wrapper.find('button').exists()).toBe(false)
  useWalletStore().setAddress('0x1234567890AbcdEF1234567890aBcdef12345678')
  await flushPromises()
  expect(wrapper.find('button').text()).toContain('0x1234…5678')
})
