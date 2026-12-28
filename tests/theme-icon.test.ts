import { expect, it } from 'vitest'
import { themeGlyph } from '../src/lib/theme-icon'

it('uses the same Lucide symbols for the supported appearance settings', () => {
  expect(themeGlyph('light')).toBe('sun')
  expect(themeGlyph('dark')).toBe('moon')
  expect(themeGlyph('auto')).toBe('monitor')
  expect(themeGlyph('system')).toBe('monitor')
})
