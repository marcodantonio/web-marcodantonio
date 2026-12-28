import { expect, it, vi } from 'vitest'
import firstPaint from '../../public/theme.js?raw'

it.each([
  ['server', 'light', 'dark', 'light'],
  ['server', 'dark', 'light', 'dark'],
  ['native', 'dark', 'system', undefined],
  ['native', 'light', 'dark', 'dark'],
  ['resolve', 'dark', 'light', 'light'],
] as const)('applies %s mode to the initial %s palette with %s in storage', (mode, initial, stored, expected) => {
  const frame = document.body.appendChild(document.createElement('iframe'))

  try {
    const page = frame.contentDocument
    const browser = frame.contentWindow

    if (!page || !browser) {
      throw new Error('Missing first paint document')
    }

    const read = vi.fn(() => stored)
    Object.defineProperty(browser, 'localStorage', { value: { getItem: read } })
    const media = vi.spyOn(browser, 'matchMedia')
    const root = page.documentElement
    const meta = page.head.appendChild(page.createElement('meta'))
    meta.name = 'theme-color'
    meta.dataset['light'] = '#fafafa'
    meta.dataset['dark'] = '#111111'
    root.dataset['theme'] = initial
    const script = page.createElement('script')
    script.dataset['themeMode'] = mode
    script.textContent = firstPaint
    page.head.appendChild(script)
    expect(root.dataset['theme']).toBe(expected)
    expect(meta.content).toBe(expected === undefined ? '' : meta.dataset[expected])
    expect(media).not.toHaveBeenCalled()

    if (mode === 'server') {
      expect(read).not.toHaveBeenCalled()
    } else {
      expect(read).toHaveBeenCalledWith('theme')
    }
  } finally {
    vi.restoreAllMocks()
    frame.remove()
  }
})
