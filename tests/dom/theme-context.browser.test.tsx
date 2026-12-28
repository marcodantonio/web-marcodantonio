import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import ThemeContextProvider, { useTheme } from '../../src/contexts/theme-context'
import { DARK_QUERY, THEME_KEY } from '../../src/lib/theme-preference'

function Controls() {
  const { theme, preference, lend, setPreference } = useTheme()

  return (
    <>
      <output>
        {preference}/{theme}
      </output>
      <button type="button" onClick={() => lend('light')}>
        Day
      </button>
      <button type="button" onClick={() => setPreference('dark')}>
        Dark
      </button>
      <button type="button" onClick={() => lend(null)}>
        Release
      </button>
    </>
  )
}

it('keeps the active chapter color and borrows a palette only in auto mode', () => {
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
  const app = createRoot(host)
  const page = (
    <ThemeContextProvider>
      <Controls />
    </ThemeContextProvider>
  )

  try {
    expect(renderToString(page)).toContain('auto')
    flushSync(() => app.render(page))
    const [day, night, release] = host.querySelectorAll('button')
    const output = host.querySelector('output')!
    expect(output.textContent).toBe('auto/dark')
    flushSync(() => day!.click())
    expect(output.textContent).toBe('auto/light')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
    flushSync(() => night!.click())
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    expect(output.textContent).toBe('dark/dark')
    meta.content = '#123456'
    dark = false
    flushSync(() => {
      media.dispatchEvent(new MediaQueryListEvent('change', { matches: false }))
    })
    expect(root.dataset.theme).toBe('dark')
    expect(meta.content).toBe('#123456')
    localStorage.removeItem(THEME_KEY)
    flushSync(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, storageArea: localStorage }))
    })
    expect(output.textContent).toBe('auto/light')
    dark = true
    flushSync(() => {
      media.dispatchEvent(new MediaQueryListEvent('change', { matches: true }))
    })
    expect(root.dataset.theme).toBe('light')
    flushSync(() => release!.click())
    expect(output.textContent).toBe('auto/dark')
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  } finally {
    app.unmount()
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
