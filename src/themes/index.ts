import { getReadableTextColor } from '@/helpers/colors'
import { ThemeDefinition } from 'vuetify'
import DarkRedesigned from './dark/redesigned'
import DarkLegacy from './dark/legacy'
import LightRedesigned from './light/redesigned'
import LightLegacy from './light/legacy'

const themes = [DarkLegacy, DarkRedesigned, LightLegacy, LightRedesigned]

/**
 * Vuetify prefers white text on a colour even where black is much easier to
 * read. Spell out the better one for every colour, and make secondary text dark
 * enough to meet WCAG AA.
 */
function readable({ colors, ...theme }: (typeof themes)[number]['theme']): ThemeDefinition {
  const text = Object.fromEntries(Object.entries(colors).map(([name, color]) => [`on-${name}`, getReadableTextColor(color)]))
  return { ...theme, colors: { ...text, ...colors }, variables: { 'medium-emphasis-opacity': 0.7 } }
}

export default themes.reduce(
  (obj, theme) => {
    obj[theme.id] = readable(theme.theme)
    return obj
  },
  {} as Record<string, ThemeDefinition>
)

export { themes, DarkLegacy, DarkRedesigned, LightLegacy, LightRedesigned }
