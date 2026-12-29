import themes from '@/themes'
import { readability } from '@ctrl/tinycolor'
import { expect, test } from 'vitest'
import { getColorFromName, getRatioColor, getReadableTextColor } from './colors'

test('helpers/colors/getReadableTextColor', () => {
  expect(getReadableTextColor('#4e79e6')).toBe('#000000')
  expect(getReadableTextColor('#16573e')).toBe('#ffffff')
})

test.each(Object.entries(themes))('the %s theme meets WCAG AA', (_, theme) => {
  const colors = theme.colors as Record<string, string>
  for (const name of Object.keys(colors).filter(name => !name.startsWith('on-'))) {
    expect(readability(colors[name], colors[`on-${name}`]), `text on ${name}`).toBeGreaterThanOrEqual(4.5)
  }
  const surface = theme.dark ? '#212121' : '#ffffff'
  for (const name of ['accent', 'autonomi', 'ratio-bad', 'ratio-almost', 'ratio-good', 'ratio-best']) {
    expect(readability(colors[name], surface), `${name} as text`).toBeGreaterThanOrEqual(4.5)
  }
})

test('helpers/colors/getColorFromName', () => {
  expect(getColorFromName('foo')).toBe('#7b2fde')
  expect(getColorFromName('bar')).toBe('#97e374')
  expect(getColorFromName('baz')).toBe('#447ecf')
})

test('helpers/colors/getRatioColor', () => {
  expect(getRatioColor(0)).toBe('')
  expect(getRatioColor(0.01)).toBe('text-ratio-bad')
  expect(getRatioColor(0.4)).toBe('text-ratio-bad')
  expect(getRatioColor(0.5)).toBe('text-ratio-almost')
  expect(getRatioColor(0.9)).toBe('text-ratio-almost')
  expect(getRatioColor(1)).toBe('text-ratio-good')
  expect(getRatioColor(4.9)).toBe('text-ratio-good')
  expect(getRatioColor(5)).toBe('text-ratio-best')
  expect(getRatioColor(10)).toBe('text-ratio-best')
})
