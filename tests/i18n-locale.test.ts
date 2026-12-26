import { expect, test } from 'vitest'
import { createLocale } from '../src/i18n/locale'

const locale = createLocale(['it', 'en'], 'it')

test('keeps strict stored locales separate from browser language ranges', () => {
  expect(locale.isLocale('en')).toBe(true)
  expect(locale.isLocale(null)).toBe(false)
  expect(locale.resolve('en')).toBe('en')
  expect(locale.resolve('en-US')).toBe('it')
  expect(locale.resolve('constructor')).toBe('it')
  expect(locale.detect(null)).toBe('it')
  expect(locale.detect('de, EN-gb;q=0.8, it;q=0.7')).toBe('en')
  expect(locale.detect('english')).toBe('it')
  expect(locale.detect('en;q=0,it')).toBe('it')
  expect(locale.detect('fr, it', 'en')).toBe('en')
  expect(locale.detect('*', 'en')).toBe('it')
  expect(locale.detect('', 'en')).toBe('it')
  expect(createLocale(['en', 'it'], 'en').detect('fr')).toBe('en')
})

test('formats dates and numbers with explicit locale and caller options', () => {
  expect(locale.tag('it')).toBe('it-IT')
  expect(locale.tag('en')).toBe('en-US')
  expect(locale.number('it', 12.5)).toBe('12,5')
  expect(locale.number('en', 0.5, { style: 'percent' })).toBe('50%')
  const date = new Date('2025-01-01T01:00:00Z')
  expect(locale.date('en', date, { year: 'numeric', timeZone: 'America/New_York' })).toBe('2024')
  expect(locale.date('it', date)).toBe(new Intl.DateTimeFormat('it-IT').format(date))
})
