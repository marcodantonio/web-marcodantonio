import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'
import { THEME_SCRIPT } from '../src/lib/theme'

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
