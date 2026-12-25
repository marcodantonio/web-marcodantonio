import { agentDiscoveryLinks } from '@/lib/agent-discovery'
import { alternates, exploreAlternates, privacyAlternates } from '@/lib/seo'
import { absoluteUrl } from '@/site'

export function GET() {
  const lastModified = new Date().toISOString()
  const entry = (address: string, links = '') =>
    `<url>\n<loc>${address}</loc>\n${links}<lastmod>${lastModified}</lastmod>\n</url>\n`

  const pages = [alternates, exploreAlternates, privacyAlternates].flatMap((languages) => {
    const links = Object.entries(languages)
      .map(([code, href]) => `<xhtml:link rel="alternate" hreflang="${code}" href="${href}" />\n`)
      .join('')

    return [languages.it, languages.en].map((address) => entry(address, links))
  })

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages.join('')}${entry(absoluteUrl(agentDiscoveryLinks.serviceDoc))}</urlset>
`)
}
