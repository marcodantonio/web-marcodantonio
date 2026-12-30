/** The public originals must match their build inputs and remain available across scenes. */
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

test.each([
  ['portrait.jpg', 'portrait.jpg'],
  ['map.webp', 'explore/map.webp'],
] as const)('builds %s from the same bytes as its public URL', (source, path) => {
  const local = readFileSync(new URL(`../src/assets/${source}`, import.meta.url))
  const original = readFileSync(new URL(`../public/${path}`, import.meta.url))
  expect(local.equals(original)).toBe(true)
})

test('the initial and alternate scenes include responsive assets', () => {
  const template = (name: string) => readFileSync(new URL('../src/' + name + '.astro', import.meta.url), 'utf8')
  expect(template('features/home/home')).toContain('data-part="portrait"')
  expect(template('features/explore/fallback')).toContain('srcset:')
  expect(template('layouts/site-shell')).toContain('data-view=')
})
