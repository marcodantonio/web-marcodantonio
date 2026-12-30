import { expect, test } from 'vitest'
import { getHomeSeo, getTranslations } from '../src/i18n'
test('keeps synchronous page and head lookups stable through alternating languages', () => {
  const italian = getTranslations('it')
  const first = getHomeSeo('it')
  const second = getTranslations('en')
  expect(getHomeSeo('en')).not.toBe(first)
  expect(getTranslations('it')).toBe(italian)
  expect(getHomeSeo('it')).toBe(first)
  expect(getTranslations('en')).toBe(second)
})
