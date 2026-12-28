import { agentDiscoveryLinks } from '@/lib/agent-discovery'
import { alternates, exploreAlternates, privacyAlternates } from '@/lib/seo'
import { buildSitemapXml, type SitemapEntry } from '@/lib/sitemap'
import { absoluteUrl } from '@/site'

/** Build this endpoint with the static site. */
export const prerender = true

/** List the public documents. A build date does not describe when their content changed. */
export function GET() {
  const entries: SitemapEntry[] = [alternates, exploreAlternates, privacyAlternates].flatMap((languages) =>
    [languages.it, languages.en].map((loc) => ({ loc, alternates: languages }))
  )
  entries.push({ loc: absoluteUrl(agentDiscoveryLinks.serviceDoc) })

  return new Response(buildSitemapXml(entries) + '\n', {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
