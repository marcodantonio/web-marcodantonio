import { localReturnPath } from '../src/i18n/language-paths'
import { expect, test } from 'vitest'
import { createLocale, primaryLanguage } from '../src/i18n/locale'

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
  expect(locale.detect('fr, it')).toBe('it')
  expect(locale.detect('*')).toBe('it')
  expect(locale.detect('')).toBe('it')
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

test('orders accepted languages by positive quality, keeping the first equally preferred match', () => {
  expect(locale.detect('it;q=0.1, en-GB;q=0.9')).toBe('en')
  expect(locale.detect('en-US;q=0.6, it;q=0.6')).toBe('en')
  expect(locale.detect('it;q=0.4, en')).toBe('en')
  expect(locale.detect('en;q=bad, it;q=0.3')).toBe('it')
  expect(locale.detect('en;q=1.1, it;q=0.8')).toBe('it')
  expect(locale.detect('en;Q=0.000, it')).toBe('it')
  expect(locale.detect('de;q=0.1, it;q=0.9')).toBe('it')
  expect(locale.detect('de, it;q=0.9')).toBe('it')
  expect(locale.detect('*, en;q=0.5')).toBe('en')
  expect(locale.detect('en-;q=1, it')).toBe('it')
})

test('prioritizes canonical routes, stored choices, document tags and browser preferences in order', () => {
  expect(locale.preferred({ route: 'en', stored: 'it', documentLanguage: 'it' })).toBe('en')
  expect(locale.preferred({ route: 'en-US', stored: 'it', documentLanguage: 'en' })).toBe('it')
  expect(locale.preferred({ stored: 'it-IT', documentLanguage: 'EN-gb', accepted: 'it' })).toBe('en')
  expect(locale.preferred({ documentLanguage: 'xx', accepted: 'en-CA' })).toBe('en')
  expect(locale.preferred({ documentLanguage: 'en-', accepted: 'it' })).toBe('it')
  expect(locale.preferred({ documentLanguage: 'it-Latn-IT', accepted: 'en' })).toBe('it')
  expect(locale.preferred({ documentLanguage: 'it-IT', accepted: 'en' })).toBe('it')
  expect(locale.preferred({ route: 'constructor', stored: 'en-US' })).toBe('it')
  expect(createLocale(['it', 'en'], 'en').preferred({})).toBe('en')
})

test('reads only a complete document language tag without guessing a fallback', () => {
  expect(primaryLanguage(' IT-ch ')).toBe('it')
  expect(primaryLanguage('zh-Hant-TW')).toBe('zh')
  expect(primaryLanguage('it-')).toBeUndefined()
  expect(primaryLanguage('en,fr')).toBeUndefined()
  expect(primaryLanguage(null)).toBeUndefined()
})

test('return destinations are local and role checks use the decoded workspace segment', () => {
  const path = '/en/%61dmin?section=profile#settings'
  expect(localReturnPath(path)).toEqual({ path, area: 'admin', pathname: '/en/admin' })
  for (const invalid of ['//example.test', '/\\example.test', '/x/..//example.test', '/it/admin%2Fsettings', '/en/%']) {
    expect(localReturnPath(invalid)).toBeNull()
  }
})
