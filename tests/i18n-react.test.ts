import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import LanguageProvider, { useLanguage } from '../src/contexts/language-context'
import NavigationProvider from '../src/contexts/navigation-context'
import { dictionary, getHomeSeo, getTranslations, type Lang } from '../src/i18n'
import { homePath } from '../src/lib/locale'

/** Read the same catalog as the page during a server render. */
function Label() {
  const { lang, t } = useLanguage()

  return `${lang} ${t.controls.close}`
}

test.each(['it', 'en'] as const)('keeps the %s island on the page catalog', (initialLang: Lang) => {
  const children = createElement(LanguageProvider, { initialLang, children: createElement(Label) })
  const page = createElement(NavigationProvider, { path: homePath(initialLang), page: Label, children })
  expect(getTranslations(initialLang)).toBe(dictionary[initialLang])
  expect(renderToStaticMarkup(page)).toBe(`${initialLang} ${dictionary[initialLang].controls.close}`)
})

test('keeps synchronous page and head lookups stable through alternating languages', () => {
  const first = getHomeSeo('it')
  const second = getTranslations('en')
  expect(getHomeSeo('en')).not.toBe(first)
  expect(getTranslations('it')).toBe(dictionary.it)
  expect(getHomeSeo('it')).toBe(first)
  expect(dictionary.en).toBe(second)
})
