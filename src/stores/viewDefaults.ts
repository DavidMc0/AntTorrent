/** Raise this when the default view changes and saved preferences should adopt it, once. */
export const VIEW_DEFAULTS_VERSION = 1

/**
 * A persistence serializer that updates preferences saved before the current
 * view defaults. It runs on read, so it also covers imported settings and ones
 * that arrive late from a VueTorrent backend.
 *
 * The store must keep a `viewDefaults` ref, starting at `VIEW_DEFAULTS_VERSION`,
 * and save it. That is what makes this happen only once.
 */
export function viewDefaultsSerializer(adoptDefaults: (saved: Record<string, any>) => void) {
  return {
    serialize: JSON.stringify,
    deserialize: (raw: string) => {
      const saved = JSON.parse(raw)
      if (saved && typeof saved === 'object' && !(saved.viewDefaults >= VIEW_DEFAULTS_VERSION)) {
        adoptDefaults(saved)
        saved.viewDefaults = VIEW_DEFAULTS_VERSION
      }
      return saved
    }
  }
}
