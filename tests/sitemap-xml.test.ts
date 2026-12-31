import { localizedUrls, pageAlternates } from '../src/lib/locale-urls.ts'
import { locale } from '../src/i18n/locales.ts'
import { expect, it } from 'vitest'
import { buildSitemapXml, sitemapLanguages, sitemapResponse, withDefaultAlternate } from '../src/lib/sitemap'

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

it('omits the XHTML namespace when there are no alternate links', () => {
  expect(buildSitemapXml([{ loc: 'https://example.test/', alternates: {} }])).not.toContain('xhtml')
})

it('serves ordered UTF-8 XML with one final newline and preserves route cache headers', async () => {
  const entries = [{ loc: 'https://example.test/é' }, { loc: 'https://example.test/a' }]
  const headers = new Headers({ 'Cache-Control': 'public, max-age=3600', 'Cache-Tag': 'catalog' })
  const response = sitemapResponse(entries, headers)

  expect(response.headers.get('Content-Type')).toBe('application/xml; charset=utf-8')
  expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600')
  expect(response.headers.get('Cache-Tag')).toBe('catalog')
  expect(headers.has('Content-Type')).toBe(false)
  expect(await response.text()).toBe(buildSitemapXml(entries) + '\n')
  expect(sitemapResponse(entries).headers.has('Cache-Control')).toBe(false)
})

it('keeps x-default as an alternate without indexing a third page', () => {
  const links = { 'x-default': 'https://example.test/', it: 'https://example.test/it', en: 'https://example.test/en' }
  expect(sitemapLanguages(links, { priority: '0.5' })).toEqual([
    { loc: links.it, alternates: links, priority: '0.5' },
    { loc: links.en, alternates: links, priority: '0.5' },
  ])
})

it('uses the primary language URL even on the home page', () => {
  const links = { en: '/en', it: '/it' }
  expect(withDefaultAlternate(links, 'en')).toEqual({ ...links, 'x-default': '/en' })
  expect(withDefaultAlternate(links, 'it')['x-default']).toBe('/it')
  expect(() => withDefaultAlternate({ en: '' }, 'en')).toThrow()
})

it('keeps canonical origin, language and default consistent across the head and sitemap', () => {
  const site = new URL('https://canonical.example')
  const links = pageAlternates(locale, site, '/guide', (lang, slug) => '/' + lang + '/' + slug)
  for (const lang of locale.languages) expect(links[lang]).toBe(site.origin + '/' + lang + '/guide')
  expect(links['x-default']).toBe(links[locale.fallback])
  expect(() => localizedUrls(locale, site, () => '//other.example/page')).toThrow()
  expect(() => localizedUrls(locale, site, () => '/wrong/path')).toThrow()
  expect(localizedUrls(locale, site, (lang) => '/' + lang + '/guide/?test=1#section')).toEqual(links)
})
