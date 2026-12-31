import { expect, test } from 'vitest'
import { getTranslations } from '../src/i18n'
test('keeps synchronous page and head lookups stable through alternating languages', () => {
  const italian = getTranslations('it')
  const first = getTranslations('it').seo
  const second = getTranslations('en')
  expect(getTranslations('en').seo).not.toBe(first)
  expect(getTranslations('it')).toBe(italian)
  expect(getTranslations('it').seo).toBe(first)
  expect(getTranslations('en')).toBe(second)
})
