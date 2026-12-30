import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
const THEME_SCRIPT = readFileSync(new URL('../public/theme.js', import.meta.url), 'utf8')

test('first paint follows system dark even when storage is blocked', () => {
  const dataset = {}
  runInNewContext(THEME_SCRIPT, {
    document: { documentElement: { dataset } },
    matchMedia: () => ({ matches: true }),
  })
  expect(dataset).toEqual({ theme: 'dark' })
})

test.each(['dark', 'light'] as const)('first paint honors explicit %s without a media query', (theme) => {
  const dataset = {}
  runInNewContext(THEME_SCRIPT, {
    document: { documentElement: { dataset } },
    localStorage: { getItem: () => theme },
  })
  expect(dataset).toEqual({ theme })
})

test('first paint falls back to light without storage or a media query', () => {
  const dataset = {}
  runInNewContext(THEME_SCRIPT, { document: { documentElement: { dataset } } })
  expect(dataset).toEqual({ theme: 'light' })
})

test.each(['auto', 'system', 'invalid'])('resolves %s just like the live preference without rewriting it', (value) => {
  const dataset = { theme: 'dark' }
  const meta = { dataset: { light: '#fff', dark: '#000' }, content: '#000' }
  runInNewContext(THEME_SCRIPT, {
    document: { documentElement: { dataset }, head: { querySelector: () => meta } },
    localStorage: { getItem: () => value },
    matchMedia: () => ({ matches: false }),
  })
  expect(dataset.theme).toBe('light')
  expect(meta.content).toBe('#fff')
})
