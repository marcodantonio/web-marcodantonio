import { expect, test, vi } from 'vitest'
import { localizedPages, switchedPath } from '../src/lib/locale'

test('uses the generated paths in both directions, including after navigating to the map', () => {
  const relative = vi.fn((code: string, slug = '') => {
    const prefix = code === 'it' ? '' : '/en'

    return slug ? `${prefix}/${slug}` : prefix || '/'
  })
  const pages = localizedPages(relative)
  expect(pages).toEqual([
    { it: '/', en: '/en' },
    { it: '/esplora', en: '/en/explore' },
    { it: '/privacy', en: '/en/privacy' },
  ])
  expect(relative).toHaveBeenCalledTimes(6)

  for (const { it, en } of pages) {
    expect(switchedPath(pages, it, 'it', 'en')).toBe(en)
    expect(switchedPath(pages, en, 'en', 'it')).toBe(it)
    expect(switchedPath([], it, 'it', 'en')).toBe(en)
  }

  expect(switchedPath(pages, '/missing', 'it', 'en')).toBeUndefined()
  expect(switchedPath(pages, '/en/404', 'en', 'it')).toBeUndefined()
})
