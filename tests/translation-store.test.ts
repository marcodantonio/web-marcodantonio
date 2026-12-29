import { createInstance } from 'i18next'
import { expect, it, vi } from 'vitest'
import { translationStore } from '../src/i18n/translation-store'

async function createEngine() {
  const instance = createInstance()
  await instance.init({
    lng: 'it',
    fallbackLng: false,
    resources: { it: { translation: { title: 'Pagina' } }, en: { translation: { title: 'Page' } } },
  })

  return instance
}

it('shares snapshots only within one instance and keeps pinned catalogs on language changes', async () => {
  const engine = await createEngine()
  const store = translationStore(engine)
  const other = translationStore(await createEngine())
  const before = store.snapshot()
  const separate = other.snapshot()

  expect(translationStore(engine)).toBe(store)
  expect(store.snapshot()).toBe(before)
  expect(before.catalog.instance).toBe(engine)
  await engine.changeLanguage('en')

  expect(store.snapshot()).not.toBe(before)
  expect(store.snapshot().language).toBe('en')
  expect(store.snapshot().catalog).toBe(before.catalog)
  expect(before.language).toBe('it')
  expect(other.snapshot()).toBe(separate)
})

it('publishes bundle changes before notifying listeners and stays current without subscribers', async () => {
  const engine = await createEngine()
  const store = translationStore(engine)
  const before = store.snapshot()
  const observe = vi.fn(store.snapshot)
  const stop = store.subscribe(observe)

  engine.addResource('en', 'translation', 'title', 'Updated')
  const updated = store.snapshot()
  expect(updated.catalog).not.toBe(before.catalog)
  expect(observe).toHaveBeenCalledOnce()
  expect(observe).toHaveReturnedWith(updated)

  stop()
  engine.removeResourceBundle('en', 'translation')
  expect(store.snapshot().catalog).not.toBe(updated.catalog)
  expect(observe).toHaveBeenCalledOnce()
})

it('keeps the active snapshot stable when the same language is selected again', async () => {
  const engine = await createEngine()
  const store = translationStore(engine)
  const before = store.snapshot()
  const observe = vi.fn()
  const stop = store.subscribe(observe)
  await engine.changeLanguage('it')
  stop()
  expect(store.snapshot()).toBe(before)
  expect(observe).not.toHaveBeenCalled()
})
