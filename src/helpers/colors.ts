import { mostReadable, random } from '@ctrl/tinycolor'

function djb2Hash(str: string): number {
  let hash = 5381
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i)
  }
  return hash >>> 0 // ensure non-negative integer
}

export function getColorFromName(name: string) {
  const color = random({
    seed: djb2Hash(name)
  })

  return color.toHexString()
}

/** Black or white, whichever has more contrast on `background`. One of them always meets WCAG AA. */
export function getReadableTextColor(background: string) {
  return mostReadable(background, ['#ffffff', '#000000'])!.toHexString()
}

export function getRatioColor(ratio: number) {
  // Nothing uploaded yet, which is normal for a new torrent. Dashboard items pass text.
  if (Number(ratio) === 0) return ''
  if (ratio < 0.5) return 'text-ratio-bad'
  if (ratio < 1) return 'text-ratio-almost'
  if (ratio < 5) return 'text-ratio-good'
  return 'text-ratio-best'
}
