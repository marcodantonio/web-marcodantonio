import { expect, test } from 'vitest'
import { factsJson, robotsOf, socialTags } from '../src/lib/page-head'

const page = { title: 'Title', description: 'Text', canonical: 'https://example.test/it' }
const card = { site: 'Example', locale: 'it_IT' }

test('only a page with a public address enters the search results', () => {
  expect(robotsOf(page)).toBe('index, follow, max-image-preview:large')
  expect(robotsOf({ ...page, indexed: false })).toBe('noindex')
  expect(robotsOf({ title: 'Title', indexed: true })).toBe('noindex')
})

test('the preview has an address and a picture only when the page has them', () => {
  expect(socialTags(page)).toEqual([])
  expect(socialTags({ title: 'Title', card })).toEqual([])
  const names = (head: Parameters<typeof socialTags>[0]) => socialTags(head).map((tag) => tag.property ?? tag.name)
  expect(names({ ...page, canonical: undefined, card: { ...card, imageText: 'Alt' } })).toEqual([
    'og:type',
    'og:site_name',
    'og:title',
    'og:description',
    'og:locale',
    'twitter:card',
  ])
  const full = {
    ...card,
    type: 'article' as const,
    otherLocales: ['en_US'],
    image: 'https://example.test/a.jpg',
    imageText: 'Alt',
    details: { 'article:published_time': '2026-01-01' },
  }
  expect(socialTags({ ...page, card: full })).toEqual(
    expect.arrayContaining([
      { property: 'og:type', content: 'article' },
      { property: 'article:published_time', content: '2026-01-01' },
      { property: 'og:url', content: page.canonical },
      { property: 'og:locale:alternate', content: 'en_US' },
      { property: 'og:image', content: 'https://example.test/a.jpg' },
      { property: 'og:image:alt', content: 'Alt' },
    ])
  )
})

test('facts cannot close their script element', () => {
  expect(factsJson({ name: '</script>' })).toBe('{"name":"\\u003c/script>"}')
})
