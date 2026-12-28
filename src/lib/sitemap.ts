export type SitemapEntry = {
  loc: string
  alternates?: Readonly<Record<string, string>>
  lastmod?: string
  changefreq?: string
  priority?: string
}

function escapeXml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

/** Serialize an ordered URL set with optional language links and crawl metadata. */
export function buildSitemapXml(entries: readonly SitemapEntry[]): string {
  const xhtml = entries.some((entry) => entry.alternates) ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''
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
