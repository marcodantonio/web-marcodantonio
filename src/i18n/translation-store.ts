import i18next, { type i18n } from 'i18next'
import { initializeCatalog } from './catalog'
import { locale } from './locales'

let emptyInstance: i18n | undefined

function defaultInstance() {
  if (i18next.isInitialized) {
    return i18next
  }

  // Isolated renders without dashboard bootstrap still resolve keys and default values.
  emptyInstance ??= initializeCatalog(locale.fallback, locale.languages)

  return emptyInstance
}

function createStore(instance: i18n) {
  const listeners = new Set<() => void>()
  let current = { catalog: { instance }, language: instance.language }

  let pinned = current

  function notify() {
    for (const listener of listeners) {
      listener()
    }
  }

  // Pinned views supply their own language and only need a fresh snapshot on bundle edits.
  function invalidate() {
    current = { catalog: { instance }, language: instance.language }
    pinned = current
    notify()
  }

  instance.on('languageChanged', () => {
    if (current.language !== instance.language) {
      current = { catalog: current.catalog, language: instance.language }
      notify()
    }
  })
  instance.on('loaded', invalidate)
  instance.store.on('added', invalidate)
  instance.store.on('removed', invalidate)

  return {
    snapshot: () => current,
    pinnedSnapshot: () => pinned,
    subscribe(listener: () => void) {
      listeners.add(listener)

      return () => {
        listeners.delete(listener)
      }
    },
  }
}

const stores = new WeakMap<i18n, ReturnType<typeof createStore>>()

/** Observe an instance once, even before any views subscribe to its lazy bundles. */
export function translationStore(provided: i18n | null) {
  const instance = provided ?? defaultInstance()
  let store = stores.get(instance)

  if (!store) {
    store = createStore(instance)
    stores.set(instance, store)
  }

  return store
}
