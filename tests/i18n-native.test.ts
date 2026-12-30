import { expect, test } from 'vitest'
import { createTranslationTree, getTranslations, locale } from '../src/i18n'

test('keeps prepared catalogs isolated while activating another language', async () => {
  const it = createTranslationTree('it', locale.languages)
  const en = createTranslationTree('en', locale.languages)
  expect(it.instance).not.toBe(en.instance)
  await it.ensure('en')

  for (const tree of [it, en]) {
    expect(tree.instance.getResourceBundle('en', 'translation')).toEqual(getTranslations('en'))
  }

  expect(it.instance.language).toBe('it')
  expect(en.instance.language).toBe('en')
  expect(it.instance.getResourceBundle('it', 'translation')).toEqual(getTranslations('it'))
})
