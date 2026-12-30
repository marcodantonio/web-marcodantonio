import { createInstance } from 'i18next'
import { expect, test, vi } from 'vitest'
import { loadLanguage, createTranslationTree, locale } from '../../src/i18n'

test('keeps a pinned translator stable across language switches and refreshes it on bundle edits', async () => {
  const instance = createInstance()
  await instance.init({
    lng: 'it',
    fallbackLng: false,
    resources: { it: { translation: { title: 'Pagina' } }, en: { translation: { title: 'Page' } } },
  })
  const changed = vi.fn()

  const fixed = instance.getFixedT('en')
  const label = () => instance.t('title') + ' / ' + fixed('title')
  const update = () => changed(fixed('title'))
  instance.store.on('added', update)
  try {
    expect(label()).toBe('Pagina / Page')
    await instance.changeLanguage('en')
    expect(label()).toBe('Page / Page')
    expect(changed).not.toHaveBeenCalled()
    instance.addResource('en', 'translation', 'title', 'Updated')
    expect(label()).toBe('Updated / Updated')
    expect(changed).toHaveBeenLastCalledWith('Updated')
  } finally {
    instance.store.off('added', update)
  }
})

test('loads a pinned language without switching the active catalog', async () => {
  await loadLanguage('it')
  const tree = createTranslationTree('it', locale.languages)
  await tree.ensure('en')
  expect(tree.instance.hasResourceBundle('en', 'translation')).toBe(true)
  expect(tree.instance.language).toBe('it')
})
