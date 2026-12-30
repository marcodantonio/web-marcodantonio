import { expect, it, vi } from 'vitest'
import { bindPalette } from '../../src/layouts/palette'
import { DARK_QUERY, THEME_KEY } from '../../src/lib/theme-preference'
it('keeps the active chapter color and follows the device in system mode', () => {
  const root = document.documentElement
  const previous = root.dataset.theme
  const stored = localStorage.getItem(THEME_KEY)
  localStorage.removeItem(THEME_KEY)
  const host = document.body.appendChild(document.createElement('main'))
  const meta = document.head.appendChild(document.createElement('meta'))
  meta.name = 'theme-color'
  meta.dataset.light = '#fff'
  meta.dataset.dark = '#000'
  let dark = true
  const media = window.matchMedia(DARK_QUERY)
  vi.spyOn(media, 'matches', 'get').mockImplementation(() => dark)
  vi.spyOn(window, 'matchMedia').mockReturnValue(media)
  const palette = bindPalette(() => undefined)
  const value = () => palette.store.getSnapshot() + '/' + root.dataset.theme
  try {
    expect(value()).toBe('system/dark')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
    palette.store.set('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(value()).toBe('dark/dark')
    meta.content = '#123456'
    dark = false
    media.dispatchEvent(new MediaQueryListEvent('change', { matches: false }))
    expect(root.dataset.theme).toBe('dark')
    expect(meta.content).toBe('#123456')
    localStorage.removeItem(THEME_KEY)
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, storageArea: localStorage }))
    expect(value()).toBe('system/light')
    dark = true
    media.dispatchEvent(new MediaQueryListEvent('change', { matches: true }))
    expect(root.dataset.theme).toBe('dark')
    expect(value()).toBe('system/dark')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  } finally {
    palette.dispose()
    host.remove()
    meta.remove()
    vi.restoreAllMocks()

    if (previous === undefined) {
      delete root.dataset.theme
    } else {
      root.dataset.theme = previous
    }

    if (stored === null) {
      localStorage.removeItem(THEME_KEY)
    } else {
      localStorage.setItem(THEME_KEY, stored)
    }
  }
})
