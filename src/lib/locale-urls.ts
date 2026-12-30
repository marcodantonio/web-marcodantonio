import { locale } from '../i18n/locales.ts'
import { withDefaultAlternate } from './sitemap.ts'

type Language = (typeof locale.languages)[number]
type LocalPath = (language: Language, slug?: string) => string

/** Accept only local paths generated for the requested locale. Never publish query strings or fragments. */
export function localizedUrls(site: URL, pathFor: (language: Language) => string) {
  const links = {} as Record<Language, string>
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
export function pageAlternates(site: URL, path: string, relative: LocalPath) {
  const slug = path.replace(/^\//u, '') || undefined
  return localizedUrls(site, (language) => relative(language, slug))
}
