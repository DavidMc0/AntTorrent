import { vi } from 'vitest'

vi.mock('vue-router')

// jsdom has none, and Vuetify's progress circles and tabs need one to exist.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
