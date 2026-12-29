/** Raise this when the default view changes and saved preferences should adopt it, once. */
/** Version 1: the compact table. Version 2: no statistics or speed graph in the sidebar. */
export const VIEW_DEFAULTS_VERSION = 2

/**
 * A persistence serializer that updates preferences saved before the current
 * view defaults. It runs on read, so it also covers imported settings and ones
 * that arrive late from a VueTorrent backend.
 *
 * The store must keep a `viewDefaults` ref, starting at `VIEW_DEFAULTS_VERSION`,
 * and save it. That is what makes this happen only once.
 *
 * `adoptDefaults` gets the version the preferences were saved with (0 if none),
 * and must only touch what changed after it.
 */
export function viewDefaultsSerializer(adoptDefaults: (saved: Record<string, any>, from: number) => void) {
  return {
    serialize: JSON.stringify,
    deserialize: (raw: string) => {
      const saved = JSON.parse(raw)
      const from = Number(saved?.viewDefaults) || 0
      if (saved && typeof saved === 'object' && from < VIEW_DEFAULTS_VERSION) {
        adoptDefaults(saved, from)
        saved.viewDefaults = VIEW_DEFAULTS_VERSION
      }
      return saved
    }
  }
}
