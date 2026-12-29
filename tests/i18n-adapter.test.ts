import { jsx } from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { getTranslations } from '../src/i18n'
import { I18nextProvider, useTranslation } from '../src/i18n/react'

test('uses a prepared dictionary per server tree and restores the enclosing language', () => {
  const instances = new Set()

  function Label() {
    const { i18n } = useTranslation()
    const language = i18n.language
    instances.add(i18n)
    expect(i18n.getResourceBundle(language, 'translation')).toEqual(getTranslations(language === 'it' ? 'it' : 'en'))

    return language
  }

  const inner = jsx(I18nextProvider, { language: 'en', children: jsx(Label, {}) }, 'inner')
  const children = [jsx(Label, {}, 'before'), inner, jsx(Label, {}, 'after')]
  const page = renderToStaticMarkup(jsx(I18nextProvider, { language: 'it', children }))
  expect(page).toBe('itenit')
  expect(instances.size).toBe(2)
})
