import { expect, it, vi } from 'vitest'
import { initializeCatalog } from '../src/i18n/catalog'

function createEngine() {
  const instance = initializeCatalog('it', ['it', 'en'])
  instance.addResourceBundle('it', 'translation', { title: 'Pagina' })
  instance.addResourceBundle('en', 'translation', { title: 'Page' })
  return instance
}

it('isolates the current language and preserves fixed translations', async () => {
  const engine = createEngine()
  const other = createEngine()
  const pinned = engine.getFixedT('it')
  await engine.changeLanguage('en')
  expect(engine.t('title')).toBe('Page')
  expect(pinned('title')).toBe('Pagina')
  expect(other.language).toBe('it')
  expect(other.t('title')).toBe('Pagina')
})

it('publishes the updated bundle before notifying and supports removal after unsubscribe', () => {
  const engine = createEngine()
  const fixed = engine.getFixedT('en')
  const observe = vi.fn(() => fixed('title'))
  engine.store.on('added', observe)
  engine.addResource('en', 'translation', 'title', 'Updated')
  expect(observe).toHaveBeenCalledOnce()
  expect(observe).toHaveReturnedWith('Updated')
  engine.store.off('added', observe)
  engine.removeResourceBundle('en', 'translation')
  expect(engine.hasResourceBundle('en', 'translation')).toBe(false)
  engine.addResource('en', 'translation', 'title', 'New')
  expect(fixed('title')).toBe('New')
  expect(observe).toHaveBeenCalledOnce()
})

it('keeps the existing bundle when the same language is selected', async () => {
  const engine = createEngine()
  const bundle = engine.getResourceBundle('it', 'translation')
  await engine.changeLanguage('it')
  expect(engine.getResourceBundle('it', 'translation')).toBe(bundle)
})
