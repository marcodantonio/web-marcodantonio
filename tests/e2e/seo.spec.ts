import { expect, test } from './fixture'

test.use({ javaScriptEnabled: false })

test('localized documents advertise their sitemap and retain the Italian default', async ({ page, request }) => {
  const response = await request.get('/sitemap.xml')
  expect(response.ok()).toBe(true)
  const xml = await response.text()
  expect(xml).not.toContain('<lastmod>')
  expect(xml).not.toContain('/404')
  const entries = xml.split('<url>').slice(1)
  expect(entries).toHaveLength(7)
  const origin = 'https://marcodantonio.it'

  for (const [it, en] of [
    ['/it', '/en'],
    ['/it/explore', '/en/explore'],
    ['/it/privacy', '/en/privacy'],
  ] as const) {
    await page.goto(en)
    await expect(page.locator('head link[rel="sitemap"]')).toHaveAttribute('href', '/sitemap.xml')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + en)
    const entry = entries.find((item) => item.includes(`<loc>${origin + en}</loc>`))

    for (const [code, path] of Object.entries({ it, en, 'x-default': it })) {
      await expect(page.locator(`head link[rel="alternate"][hreflang="${code}"]`)).toHaveAttribute(
        'href',
        origin + path
      )
      expect(entry).toContain(`hreflang="${code}" href="${origin + path}"`)
    }
  }
})
