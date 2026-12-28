import { expect, it } from 'vitest'
import { buildSitemapXml } from '../src/lib/sitemap'

it('emits an empty URL set without a language namespace', () => {
  expect(buildSitemapXml([])).toBe(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '</urlset>',
    ].join('\n')
  )
  expect(buildSitemapXml([{ loc: 'https://example.test/' }])).not.toContain('xhtml')
})

it('escapes localized links and writes optional metadata only for the corresponding page', () => {
  const xml = buildSitemapXml([
    {
      loc: 'https://example.test/?a=1&b=<value>',
      alternates: { 'en"': 'https://example.test/en?a="b"&c=2' },
      lastmod: '2026-12-27',
      changefreq: 'weekly',
      priority: '0.5',
    },
    { loc: 'https://example.test/plain' },
  ])
  expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
  expect(xml).toContain('<loc>https://example.test/?a=1&amp;b=&lt;value&gt;</loc>')
  expect(xml).toContain('hreflang="en&quot;" href="https://example.test/en?a=&quot;b&quot;&amp;c=2"')
  expect(xml).toContain('<lastmod>2026-12-27</lastmod>')
  expect(xml).toContain('<changefreq>weekly</changefreq>')
  expect(xml).toContain('<priority>0.5</priority>')
  expect(xml).toContain('<url>\n    <loc>https://example.test/plain</loc>\n  </url>\n</urlset>')
})
