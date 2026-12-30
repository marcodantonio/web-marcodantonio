import { submitConsent, watchVisitConsent } from '../../src/lib/consent-state'
import { mountTheme } from '../../src/lib/theme-controls'
import { expect, it, vi } from 'vitest'
import {
  applyDocumentTheme,
  createThemePreference,
  THEME_KEY,
  preferenceStorage,
  watchStoredTheme,
  watchThemeRestore,
  watchSystemTheme,
} from '../../src/lib/theme-preference'

it('reacts only to theme changes or a local storage clear and detaches cleanly', () => {
  const changed = vi.fn()
  const stop = watchStoredTheme(changed)
  const dispatch = (key: string | null, newValue: string | null, storageArea = localStorage) =>
    window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea }))

  try {
    dispatch('unrelated', 'dark')
    dispatch(THEME_KEY, 'light', sessionStorage)
    expect(changed).not.toHaveBeenCalled()
    dispatch(THEME_KEY, 'dark')
    dispatch(THEME_KEY, 'unknown')
    dispatch(THEME_KEY, 'light')
    dispatch(null, null)
    expect(changed.mock.calls).toEqual([['dark'], [null], ['light'], [null]])
  } finally {
    stop()
  }

  dispatch(THEME_KEY, 'dark')
  expect(changed).toHaveBeenCalledTimes(4)
})

it('survives quota exhaustion while leaving the persisted choice unchanged', () => {
  const previous = localStorage.getItem(THEME_KEY)
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError')
  })

  try {
    expect(preferenceStorage.set(THEME_KEY, 'dark')).toBe(false)
    expect(preferenceStorage.get(THEME_KEY)).toBe(previous)
  } finally {
    write.mockRestore()
  }
})

it('uses the same media query listener for setup and teardown', () => {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const query = vi.spyOn(window, 'matchMedia').mockReturnValue(media)
  const changed = vi.fn()
  const stop = watchSystemTheme(changed)

  try {
    media.dispatchEvent(new MediaQueryListEvent('change', { matches: !media.matches }))
    expect(changed).toHaveBeenCalledOnce()
    stop()
    media.dispatchEvent(new MediaQueryListEvent('change', { matches: media.matches }))
    expect(changed).toHaveBeenCalledOnce()
  } finally {
    stop()
    query.mockRestore()
  }
})

it('applies explicit colors, avoids redundant DOM changes and restores native system mode', () => {
  const root = document.documentElement
  const previous = root.dataset['theme']
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  meta.dataset['light'] = '#fafafa'
  meta.dataset['dark'] = '#111111'
  document.head.append(meta)
  const observer = new MutationObserver(() => undefined)

  try {
    applyDocumentTheme('dark')
    expect(root.dataset['theme']).toBe('dark')
    expect(meta.content).toBe('#111111')
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    applyDocumentTheme('dark')
    expect(observer.takeRecords()).toHaveLength(0)
    applyDocumentTheme('light')
    expect(meta.content).toBe('#fafafa')
    meta.remove()
    delete root.dataset['theme']
    applyDocumentTheme('light')
    expect(root.dataset['theme']).toBe('light')
  } finally {
    observer.disconnect()
    meta.remove()

    if (previous === undefined) {
      delete root.dataset['theme']
    } else {
      root.dataset['theme'] = previous
    }
  }
})

it('shares a temporary choice, accepts a storage clear and detaches the last subscriber', () => {
  const saved = localStorage.getItem(THEME_KEY)
  localStorage.setItem(THEME_KEY, 'light')
  const store = createThemePreference()
  const first = vi.fn()
  const second = vi.fn()
  expect(store.getSnapshot()).toBe('light')
  const stopFirst = store.subscribe(first)
  const stopSecond = store.subscribe(second)
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Full', 'QuotaExceededError')
  })

  try {
    store.set('dark')
    expect(store.getSnapshot()).toBe('dark')
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
    stopFirst()
    window.dispatchEvent(new Event('focus'))
    expect(store.getSnapshot()).toBe('dark')
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    expect(store.getSnapshot()).toBe('dark')
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
    expect(store.getSnapshot()).toBe('system')
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledTimes(2)
    expect(write).toHaveBeenCalledOnce()
    stopSecond()
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: 'dark', storageArea: localStorage }))
    expect(second).toHaveBeenCalledTimes(2)
  } finally {
    write.mockRestore()
    stopFirst()
    stopSecond()

    if (saved === null) {
      localStorage.removeItem(THEME_KEY)
    } else {
      localStorage.setItem(THEME_KEY, saved)
    }
  }
})

it('recovers missed theme changes on focus without resetting a palette when storage is blocked', () => {
  const saved = localStorage.getItem(THEME_KEY)
  localStorage.setItem(THEME_KEY, 'light')
  const store = createThemePreference()
  const changed = vi.fn()
  const stop = store.subscribe(changed)
  const read = vi.spyOn(Storage.prototype, 'getItem')

  try {
    localStorage.setItem(THEME_KEY, 'dark')
    window.dispatchEvent(new Event('focus'))
    expect(store.getSnapshot()).toBe('dark')
    window.dispatchEvent(new Event('focus'))
    read.mockImplementationOnce(() => {
      throw new DOMException('Denied', 'SecurityError')
    })
    window.dispatchEvent(new Event('focus'))
    expect(store.getSnapshot()).toBe('dark')
    expect(changed).toHaveBeenCalledOnce()
    localStorage.removeItem(THEME_KEY)
    window.dispatchEvent(new Event('focus'))
    expect(store.getSnapshot()).toBe('system')
    expect(changed).toHaveBeenCalledTimes(2)
    stop()
    read.mockClear()
    window.dispatchEvent(new Event('focus'))
    expect(read).not.toHaveBeenCalled()
  } finally {
    stop()
    read.mockRestore()

    if (saved === null) {
      localStorage.removeItem(THEME_KEY)
    } else {
      localStorage.setItem(THEME_KEY, saved)
    }
  }
})

it('reconciles a restored page with storage without echoing remote updates', () => {
  const saved = localStorage.getItem(THEME_KEY)
  localStorage.removeItem(THEME_KEY)
  const store = createThemePreference()
  const changed = vi.fn()
  const stop = store.subscribe(changed)

  try {
    expect(store.getSnapshot()).toBe('system')
    store.set('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('light')
    expect(store.getSnapshot()).toBe('light')
    localStorage.setItem(THEME_KEY, 'dark')
    window.dispatchEvent(new PageTransitionEvent('pageshow'))
    expect(store.getSnapshot()).toBe('light')
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    expect(store.getSnapshot()).toBe('dark')
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue: 'light', storageArea: localStorage }))
    expect(store.getSnapshot()).toBe('light')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
  } finally {
    stop()

    if (saved === null) {
      localStorage.removeItem(THEME_KEY)
    } else {
      localStorage.setItem(THEME_KEY, saved)
    }
  }
})

it('retains the in-memory preference across a new subscription when writes are blocked', () => {
  const store = createThemePreference()
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage blocked', 'SecurityError')
  })

  try {
    const stop = store.subscribe(vi.fn())
    store.set('dark')
    stop()
    const detach = store.subscribe(vi.fn())
    expect(store.getSnapshot()).toBe('dark')
    detach()
  } finally {
    write.mockRestore()
  }
})

it('mounts a single theme controller, follows other tabs and detaches the active controls', () => {
  const root = document.documentElement
  const initial = root.dataset['theme']
  const previous = localStorage.getItem(THEME_KEY)
  const radio = document.createElement('input')
  radio.type = 'radio'
  radio.name = 'site-theme'
  radio.value = 'dark'
  document.body.append(radio)
  localStorage.setItem(THEME_KEY, 'light')
  const first = mountTheme()
  const second = mountTheme()
  first.dispose()
  const write = vi.spyOn(Storage.prototype, 'setItem')
  try {
    expect(root.dataset['theme']).toBe('light')
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, storageArea: localStorage, newValue: 'dark' }))
    expect(radio.checked).toBe(true)
    expect(root.dataset['theme']).toBe('dark')
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage, newValue: null }))
    expect(radio.checked).toBe(false)
    expect(write).not.toHaveBeenCalled()
    radio.click()
    expect(write).toHaveBeenCalledExactlyOnceWith(THEME_KEY, 'dark')
    second.dispose()
    radio.dispatchEvent(new Event('change', { bubbles: true }))
    expect(write).toHaveBeenCalledTimes(1)
  } finally {
    write.mockRestore()
    second.dispose()
    radio.remove()
    if (previous === null) localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, previous)
    if (initial === undefined) delete root.dataset['theme']
    else root.dataset['theme'] = initial
  }
})

it('restores a choice on swaps and visibility changes even if the storage API is blocked', () => {
  const original = document.documentElement.dataset['theme']
  const state = createThemePreference()
  const render = vi.fn()
  const stop = state.bind(render)
  try {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new Event('visibilitychange'))
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    document.dispatchEvent(new Event('astro:page-load'))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    state.set('dark')
    document.documentElement.dataset['theme'] = 'light'
    document.dispatchEvent(new Event('astro:page-load'))
    expect(document.documentElement.dataset['theme']).toBe('dark')
    document.dispatchEvent(new Event('visibilitychange'))
    document.dispatchEvent(new Event('astro:after-swap'))
    expect(render).toHaveBeenLastCalledWith('dark', 'dark')
  } finally {
    stop()
    vi.restoreAllMocks()
    if (original === undefined) delete document.documentElement.dataset['theme']
    else document.documentElement.dataset['theme'] = original
  }
})

it('cancels the consent prompt if another tab already made a choice', () => {
  vi.useFakeTimers()
  let cookie = ''
  const prompt = vi.fn()
  const choice = vi.fn()
  const observer = watchVisitConsent(
    () => vi.fn(),
    async () => undefined,
    choice
  )
  try {
    vi.spyOn(document, 'cookie', 'get').mockImplementation(() => cookie)
    expect(submitConsent(observer, 'invalid')).toBe(false)
    observer.ask(prompt, 50)
    cookie = 'consent=no'
    vi.advanceTimersByTime(51)
    expect(prompt).not.toHaveBeenCalled()
    expect(choice).toHaveBeenLastCalledWith('no')
    const refresh = vi.fn()
    const stop = watchThemeRestore(refresh)
    try {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
      document.dispatchEvent(new Event('visibilitychange'))
      expect(refresh).not.toHaveBeenCalled()
    } finally {
      stop()
    }
  } finally {
    observer.dispose()
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})
