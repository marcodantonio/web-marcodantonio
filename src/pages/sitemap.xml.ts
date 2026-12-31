import { agentDiscoveryLinks } from '@/lib/agent-discovery'
import { getRelativeLocaleUrl } from 'astro:i18n'
import { locale } from '@/i18n/locales'
import { localizedPages } from '@/lib/locale'
import { localizedUrls } from '@/lib/locale-urls'
import { sitemapLanguages, sitemapResponse, type SitemapEntry } from '@/lib/sitemap'
import { SITE_URL, absoluteUrl } from '@/site'

/** Build this endpoint with the static site. */
export const prerender = true

/** List the public documents. A build date does not describe when their content changed. */
export function GET() {
  const entries: SitemapEntry[] = localizedPages(getRelativeLocaleUrl).flatMap((paths) =>
    sitemapLanguages(localizedUrls(locale, new URL(SITE_URL), (lang) => paths[lang]))
  )
  entries.push({ loc: absoluteUrl(agentDiscoveryLinks.serviceDoc) })

  return sitemapResponse(entries)
}
