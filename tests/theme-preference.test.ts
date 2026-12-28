import { afterEach, expect, test, vi } from 'vitest'
import {
  explicitTheme,
  resolveTheme,
  themeWithDefault,
  preferenceStorage,
  systemDark,
  watchSystemTheme,
  watchStoredTheme,
} from '../src/lib/theme-preference'

afterEach(() => {
  vi.unstubAllGlobals()
})

test('only explicit themes override the system or server default', () => {
  expect(explicitTheme('dark')).toBe('dark')
  expect(explicitTheme('light')).toBe('light')

  for (const value of ['auto', 'system', null, undefined, {}, 'DARK']) {
    expect(explicitTheme(value)).toBeNull()
  }
})

test('persists preferences and tolerates blocked storage and media queries', () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
  expect(preferenceStorage.get('theme')).toBeNull()
  expect(preferenceStorage.set('theme', 'light')).toBe(true)
  expect(preferenceStorage.get('theme')).toBe('light')
  vi.stubGlobal('localStorage', undefined)
  expect(preferenceStorage.get('theme')).toBeNull()
  expect(preferenceStorage.set('theme', 'dark')).toBe(false)
  vi.stubGlobal('window', undefined)
  expect(systemDark()).toBe(false)
  expect(watchSystemTheme(vi.fn())()).toBeUndefined()
  expect(watchStoredTheme(vi.fn())()).toBeUndefined()
})

test('listens only to local theme changes, clears and system changes, then detaches', () => {
  const media = { matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }
  const browser = {
    localStorage: {},
    matchMedia: vi.fn(() => media),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }

  vi.stubGlobal('window', browser)
  const changed = vi.fn()
  const stored = vi.fn()
  const stopMedia = watchSystemTheme(changed)
  const stopStorage = watchStoredTheme(stored)
  expect(systemDark()).toBe(true)
  expect(browser.matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
  expect(media.addEventListener).toHaveBeenCalledWith('change', changed)
  const listener = browser.addEventListener.mock.calls[0][1]
  listener({ key: 'other', storageArea: null, newValue: 'dark' })
  listener({ key: 'theme', storageArea: {}, newValue: 'dark' })
  listener({ key: 'theme', storageArea: browser.localStorage, newValue: 'dark' })
  listener({ key: 'theme', storageArea: null, newValue: 'invalid' })
  listener({ key: null, storageArea: null, newValue: null })
  expect(stored.mock.calls).toEqual([['dark'], [null], [null]])
  stopMedia()
  stopStorage()
  expect(media.removeEventListener).toHaveBeenCalledWith('change', changed)
  expect(browser.removeEventListener).toHaveBeenCalledWith('storage', listener)
})

test('reads the system color without invoking deprecated listener APIs', () => {
  const media = { matches: true, addListener: vi.fn(), removeListener: vi.fn() }
  vi.stubGlobal('window', { matchMedia: () => media })
  expect(systemDark()).toBe(true)
  const stop = watchSystemTheme(vi.fn())
  stop()
  expect(media.addListener).not.toHaveBeenCalled()
  expect(media.removeListener).not.toHaveBeenCalled()
})

test('resolves both automatic preferences without changing explicit colors or cookie defaults', () => {
  expect(resolveTheme('auto', true)).toBe('dark')
  expect(resolveTheme('system', false)).toBe('light')
  expect(resolveTheme('dark', false)).toBe('dark')
  expect(resolveTheme('light', true)).toBe('light')
  expect(themeWithDefault('invalid', 'light')).toBe('light')
  expect(themeWithDefault('dark', 'system')).toBe('dark')
})
