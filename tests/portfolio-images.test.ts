/** The public originals must match their build inputs and remain available across scenes. */
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { PortfolioImages, usePortfolioImages } from '../src/contexts/portfolio-images'

test.each([
  ['portrait.jpg', 'portrait.jpg'],
  ['map.webp', 'explore/map.webp'],
] as const)('builds %s from the same bytes as its public URL', (source, path) => {
  const local = readFileSync(new URL(`../src/assets/${source}`, import.meta.url))
  const original = readFileSync(new URL(`../public/${path}`, import.meta.url))
  expect(local.equals(original)).toBe(true)
})

/** Read both fallbacks during the same server render. */
function SceneImages() {
  const { portrait, map } = usePortfolioImages()

  return createElement('figure', null, portrait, createElement('img', { ...map, alt: 'Map' }))
}

test('retains the Astro portrait slot and map candidates during server rendering', () => {
  const portrait = createElement('img', { src: '/portrait.webp', alt: 'Portrait', loading: 'lazy' })
  const map = { src: '/map.webp', srcSet: '/small.webp 400w, /map.webp 800w', sizes: '100vw', width: 800, height: 1100 }
  const page = createElement(PortfolioImages, { value: { portrait, map } }, createElement(SceneImages))
  const html = renderToStaticMarkup(page)
  expect(html).toContain('alt="Portrait"')
  expect(html).toContain(map.srcSet)
})

test('reports an island that omitted its images', () => {
  expect(() => renderToStaticMarkup(createElement(SceneImages))).toThrow('Missing portfolio images')
})
