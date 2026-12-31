import { expect, test } from 'vitest'
import { translationKeys } from './translation-keys'
import { getTranslations, locale } from '../src/i18n'

test.each(locale.languages)('the %s copy has the keys of the default copy', (language) => {
  expect(translationKeys(getTranslations(language))).toEqual(translationKeys(getTranslations(locale.fallback)))
})

test('detects missing keys, changed interpolation syntax and mismatched lists', () => {
  const keys = translationKeys({ list: ['{name} {count}'] })
  expect(keys).toEqual(translationKeys({ list: ['{count} for {name}'] }))
  expect(keys).not.toEqual(translationKeys({ list: ['{{name}} {count}'] }))
  expect(keys).not.toEqual(translationKeys({ list: ['{name}'] }))
  expect(keys).not.toEqual(translationKeys({ list: ['{name} {count}', 'extra'] }))
  expect(keys).not.toEqual(translationKeys({ other: ['{name} {count}'] }))
  expect(translationKeys({ total: 0 })).not.toEqual(translationKeys({ total: '0' }))
})

test('rejects broken placeholders and distinguishes null from empty groups', () => {
  expect(() => translationKeys({ message: '{{name}' })).toThrow(/message/)
  expect(() => translationKeys({ message: '{name}}' })).toThrow(/message/)
  expect(translationKeys({ item: null })).not.toEqual(translationKeys({ item: {} }))
  expect(translationKeys('{user-id}')).not.toEqual(translationKeys('{other-id}'))
})
