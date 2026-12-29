import * as service from '@/autonomi/autonomiService'
import { PaymentIncompleteError, PublishQuote } from '@/autonomi/autonomiService'
import i18n from '@/plugins/i18n'
import vuetify from '@/plugins/vuetify'
import qbit from '@/services/qbit'
import { useAutonomiStore, useTorrentStore, useWalletStore } from '@/stores'
import { flushPromises, mount, VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { toast } from 'vue3-toastify'
import PublishConfirmDialog from './PublishConfirmDialog.vue'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(), isTauri: vi.fn(() => false) }))

const HASH = 'aaa'
const quote: PublishQuote = { id: 'q', costAnt: 12.4, costIsUpperBound: false, payments: 1, isFolder: true, address: 'ab'.repeat(32), raw: null }

let wrapper: VueWrapper
/** The dialog is teleported to the body. */
const text = () => document.body.textContent!.replace(/\s+/g, ' ')
const button = (label: string) => [...document.querySelectorAll('button')].find(b => b.textContent?.includes(label))
const input = (type: string) => document.querySelector<HTMLInputElement>(`input[type="${type}"]`)

async function open({ connected = true, overrides = {} as Partial<PublishQuote> } = {}) {
  vi.spyOn(service, 'preparePublish').mockResolvedValue({ ...quote, ...overrides })
  if (connected) {
    useWalletStore().setAddress('0x1234567890AbcdEF1234567890aBcdef12345678')
    useWalletStore().antBalance = 100
  }
  wrapper = mount(PublishConfirmDialog, { props: { guid: 'g', hash: HASH }, global: { plugins: [i18n, vuetify] }, attachTo: document.body })
  await flushPromises()
}

async function attest() {
  input('checkbox')!.click()
  await nextTick()
}

async function type(word: string) {
  input('text')!.value = word
  input('text')!.dispatchEvent(new Event('input'))
  await nextTick()
}

describe('PublishConfirmDialog', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }))
    vi.stubGlobal('visualViewport', new EventTarget())
    setActivePinia(createPinia())
    useTorrentStore().torrents = [{ hash: HASH, name: 'Sintel (2010) 4K', size: 6_200_000_000, progress: 1 } as any]
    vi.spyOn(qbit, 'getTorrentFiles').mockResolvedValue([{ name: 'a/1' }, { name: 'a/2' }, { name: 'a/3' }] as any)
    vi.spyOn(qbit, 'exportTorrent').mockResolvedValue(new Blob() as any)
    vi.spyOn(toast, 'error').mockReturnValue('id')
    vi.spyOn(toast, 'success').mockReturnValue('id')
  })
  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('says what is published, what it costs and what cannot be undone', async () => {
    await open()
    expect(text()).toContain('Publish a permanent copy of “Sintel (2010) 4K”')
    expect(text()).toContain('About 12.40 ANT, paid once · plus a small network fee')
    expect(text()).toContain('3 files')
    expect(text()).toContain('It will be public.')
    expect(text()).toContain("It can't be removed, by you, by us or by anyone. Autonomi has no takedown")
    expect(text()).toContain('can be linked to this content')
    expect(text()).toContain('Your wallet may ask you to confirm more than once.')
  })

  it.each([
    [{ costAnt: 0.0004 }, 'Less than 0.01 ANT, paid once'],
    [{ costAnt: 0.0004, costIsUpperBound: true }, 'Less than 0.01 ANT, paid once'],
    [{ costAnt: 0.01 }, 'About 0.01 ANT, paid once'],
    [{ costAnt: 1.231, costIsUpperBound: true }, 'Up to 1.24 ANT, paid once'],
    [{ costAnt: 0.07, costIsUpperBound: true }, 'Up to 0.07 ANT, paid once']
  ])('words the cost of %o', async (overrides, expected) => {
    await open({ overrides })
    expect(text()).toContain(expected)
  })

  it('needs both the attestation and the typed word on a first publish', async () => {
    const pay = vi.spyOn(service, 'completePublish').mockResolvedValue({ address: quote.address, costAnt: 1 })
    await open()
    const confirm = button('Continue to payment')!
    expect(confirm.disabled).toBe(true)
    await type('PUBLISH')
    expect(confirm.disabled).toBe(true)
    await attest()
    expect(confirm.disabled).toBe(false)
    await type('publish')
    expect(confirm.disabled).toBe(true)
    expect(pay).not.toHaveBeenCalled()

    await type('PUBLISH')
    confirm.click()
    await flushPromises()
    expect(pay).toHaveBeenCalledOnce()
  })

  it('needs the attestation, but no typing, after the first publish', async () => {
    useAutonomiStore().hasPublished = true
    await open()
    expect(input('text')).toBeNull()
    expect(button('Continue to payment')!.disabled).toBe(true)
    await attest()
    expect(button('Continue to payment')!.disabled).toBe(false)
  })

  it('mentions the wallet only while none is connected, and never lets that pay', async () => {
    useAutonomiStore().hasPublished = true
    await open({ connected: false })
    expect(text()).toContain("You'll need an Arbitrum wallet with ANT and a little ETH.")
    await attest()
    expect(button('Continue to payment')!.disabled).toBe(true)

    button('Connect Wallet')!.click()
    await flushPromises()
    expect(text()).not.toContain("You'll need an Arbitrum wallet")
  })

  it('offers Continue payment instead of a fresh publish, and a way to reconnect', async () => {
    const error = new PaymentIncompleteError(quote, 'partial', 'no')
    vi.spyOn(service, 'completePublish').mockRejectedValue(error)
    await useAutonomiStore()
      .publish(HASH, quote)
      .catch(() => {})

    await open({ connected: false })
    expect(button('Continue to payment')).toBeUndefined()
    expect(button('Continue payment')).toBeDefined()
    expect(button('Connect Wallet')).toBeDefined()

    button('Connect Wallet')!.click()
    await flushPromises()
    expect(button('Connect Wallet')).toBeUndefined()
    expect(service.preparePublish).not.toHaveBeenCalled()
  })
})
