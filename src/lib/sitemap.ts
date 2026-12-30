export type SitemapEntry = {
  loc: string
  alternates?: Readonly<Record<string, string>>
  lastmod?: string
  changefreq?: string
  priority?: string
}

export function withDefaultAlternate<T extends Record<string, string>>(links: T, primary: keyof T & string) {
  const target = links[primary]
  if (!target) throw new Error('Missing default locale URL')
  return { ...links, 'x-default': target }
}

// x-default is a link relation, never an additional page.
export function sitemapLanguages(
  alternates: Readonly<Record<string, string>>,
  metadata: Omit<SitemapEntry, 'loc' | 'alternates'> = {}
): SitemapEntry[] {
  return Object.entries(alternates)
    .filter(([code]) => code !== 'x-default')
    .map(([, loc]) => ({ ...metadata, loc, alternates }))
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

/** Serialize an ordered URL set with optional language links and crawl metadata. */
export function buildSitemapXml(entries: readonly SitemapEntry[]): string {
  const hasLinks = entries.some(({ alternates }) => alternates && Object.keys(alternates).length > 0)
  const xhtml = hasLinks ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${xhtml}>`,
  ]

  for (const { loc, alternates, lastmod, changefreq, priority } of entries) {
    lines.push('  <url>', `    <loc>${escapeXml(loc)}</loc>`)

    if (alternates) {
      for (const [code, href] of Object.entries(alternates)) {
        lines.push(`    <xhtml:link rel="alternate" hreflang="${escapeXml(code)}" href="${escapeXml(href)}" />`)
      }
    }

    if (lastmod) {
      lines.push(`    <lastmod>${escapeXml(lastmod)}</lastmod>`)
    }

    if (changefreq) {
      lines.push(`    <changefreq>${escapeXml(changefreq)}</changefreq>`)
    }

    if (priority) {
      lines.push(`    <priority>${escapeXml(priority)}</priority>`)
    }

    lines.push('  </url>')
  }

  lines.push('</urlset>')

  return lines.join('\n')
}

/** Serve the URL set without changing the route's cache policy. */
export function sitemapResponse(entries: readonly SitemapEntry[], headers: HeadersInit = {}): Response {
  const response = new Response(buildSitemapXml(entries) + '\n', { headers })
  response.headers.set('Content-Type', 'application/xml; charset=utf-8')

  return response
}
