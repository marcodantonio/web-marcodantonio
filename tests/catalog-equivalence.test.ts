import i18next from 'i18next'
import { expect, it } from 'vitest'
import { getTranslations, loadLanguage, locale } from '../src/i18n'
import { serverCatalog } from '../src/i18n/catalog'

const expected = { it: 'Invia messaggio', en: 'Send message' }

it('keeps real copy fixed across concurrent, repeated and reverse-order reads', async () => {
  const language = i18next.language
  const store = i18next.store
  const languages = locale.languages
  expect([...languages].sort()).toEqual(Object.keys(expected).sort())

  const first = await Promise.all(
    languages.map(async (code) => {
      const [copy, repeated] = await Promise.all([loadLanguage(code), loadLanguage(code)])
      expect(copy).toBe(repeated)
      expect(copy.contact.send).toBe(expected[code])

      return [code, copy] as const
    })
  )

  expect(new Set(first.map(([, copy]) => copy)).size).toBe(languages.length)

  for (const [code, copy] of first.reverse()) {
    expect(getTranslations(code)).toBe(copy)
    expect(await loadLanguage(code)).toBe(copy)
    expect(copy.contact.send).toBe(expected[code])
  }

  expect(i18next.language).toBe(language)
  expect(i18next.store).toBe(store)
})

it('isolates overlapping server renders even when both use the same language key', async () => {
  const [italian, english] = await Promise.all([loadLanguage('it'), loadLanguage('en')])
  const first = serverCatalog({ it: italian, en: english })
  const second = serverCatalog({ it: english })
  const translate = first('it')
  expect(translate('contact.send')).toBe(expected.it)
  expect(second('it')('contact.send')).toBe(expected.en)
  expect(first('en')('contact.send')).toBe(expected.en)
  expect(translate('contact.send')).toBe(expected.it)
  expect(getTranslations('it').contact.send).toBe(expected.it)
})

it.each(['constructor', '__proto__', 'it-IT', ''])('rejects invalid catalog key "%s" without fallback', async (key) => {
  const current = await loadLanguage('it')
  const invalid = key as (typeof locale.languages)[number]
  await expect(loadLanguage(invalid)).rejects.toThrow(RangeError)
  expect(() => getTranslations(invalid)).toThrow(RangeError)
  expect(getTranslations('it')).toBe(current)
  expect(current.contact.send).toBe(expected.it)
})
