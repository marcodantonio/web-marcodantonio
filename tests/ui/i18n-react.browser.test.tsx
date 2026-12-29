import { createInstance } from 'i18next'
import { act, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'
import { loadLanguage } from '../../src/i18n'
import { I18nextProvider, useTranslation } from '../../src/i18n/react'

test('keeps a pinned translator stable across language switches and refreshes it on bundle edits', async () => {
  const instance = createInstance()
  await instance.init({
    lng: 'it',
    fallbackLng: false,
    resources: { it: { translation: { title: 'Pagina' } }, en: { translation: { title: 'Page' } } },
  })
  const changed = vi.fn()

  function Labels() {
    const { t } = useTranslation()
    const { t: pinned } = useTranslation(undefined, { lng: 'en' })
    useEffect(() => {
      changed(pinned('title'))
    }, [pinned])

    return <span>{[t('title'), pinned('title')].join(' / ')}</span>
  }

  const container = document.createElement('section')
  const root = createRoot(container)

  try {
    await act(async () => {
      root.render(
        <I18nextProvider i18n={instance}>
          <Labels />
        </I18nextProvider>
      )
    })
    expect(container.textContent).toBe('Pagina / Page')

    await act(async () => {
      await instance.changeLanguage('en')
    })
    expect(container.textContent).toBe('Page / Page')
    expect(changed).toHaveBeenCalledOnce()

    await act(async () => {
      instance.addResource('en', 'translation', 'title', 'Updated')
    })
    expect(container.textContent).toBe('Updated / Updated')
    expect(changed).toHaveBeenLastCalledWith('Updated')
  } finally {
    await act(async () => root.unmount())
  }
})

test('a pinned widget renders on resource edits but skips dashboard language switches', async () => {
  const instance = createInstance()
  await instance.init({
    lng: 'it',
    fallbackLng: false,
    resources: { en: { translation: { title: 'Page' } }, it: { translation: { title: 'Pagina' } } },
  })
  const rendered = vi.fn()

  function Widget() {
    const { t } = useTranslation(undefined, { lng: 'en' })
    rendered()

    return <span>{t('title')}</span>
  }

  const container = document.createElement('section')
  const root = createRoot(container)
  try {
    await act(async () => {
      root.render(
        <I18nextProvider i18n={instance}>
          <Widget />
        </I18nextProvider>
      )
    })
    expect(container.textContent).toBe('Page')
    rendered.mockClear()
    await act(async () => {
      await instance.changeLanguage('en')
    })
    expect(rendered).not.toHaveBeenCalled()
    await act(async () => {
      instance.addResource('en', 'translation', 'title', 'Updated')
    })
    expect(container.textContent).toBe('Updated')
  } finally {
    await act(async () => root.unmount())
  }
})

test('loads a pinned language inside an isolated, language-bound tree without switching the provider', async () => {
  await loadLanguage('it')
  const container = document.createElement('section')
  const root = createRoot(container)

  function Status() {
    const { i18n } = useTranslation(undefined, { lng: 'en' })

    return i18n.hasResourceBundle('en', 'translation') ? i18n.language : null
  }

  try {
    await act(async () => {
      root.render(
        <I18nextProvider language="it">
          <Status />
        </I18nextProvider>
      )
    })
    await vi.waitFor(() => expect(container.textContent).toBe('it'))
  } finally {
    await act(async () => root.unmount())
  }
})
