import type { LocalePolicy } from '../i18n/locale.ts'
import { withDefaultAlternate } from './sitemap.ts'

type SiteLocale<L extends string> = Pick<LocalePolicy<L>, 'languages' | 'fallback'>

/** Accept only local paths generated for the requested locale. Never publish query strings or fragments. */
export function localizedUrls<L extends string>(
  locale: SiteLocale<L>,
  site: URL,
  pathFor: (language: NoInfer<L>) => string
) {
  const links = {} as Record<L, string>
  for (const language of locale.languages) {
    const path = pathFor(language)
    const url = new URL(path, site.origin)
    const pathname = url.pathname.replace(/\/+$/u, '')
    if (
      !path.startsWith('/') ||
      path.startsWith('//') ||
      path.includes('\\') ||
      url.origin !== site.origin ||
      pathname.split('/')[1] !== language
    )
      throw new Error('Invalid localized document URL')
    links[language] = site.origin + pathname
  }
  return withDefaultAlternate(links, locale.fallback)
}

/** Astro supplies its route resolver to both the HTML head and the XML entrypoint. */
export function pageAlternates<L extends string>(
  locale: SiteLocale<L>,
  site: URL,
  path: string,
  relative: (language: NoInfer<L>, slug?: string) => string
) {
  const slug = path.replace(/^\//u, '') || undefined
  return localizedUrls(locale, site, (language) => relative(language, slug))
}
