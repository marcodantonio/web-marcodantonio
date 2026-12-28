import { isLang, locale, type Lang } from '../i18n/locales.ts'

/** Cookie with the language that the visitor chose. */
export const LANG_COOKIE = 'lang'

/**
 * Language for the first page. A crawler sends no language, so it keeps the page
 * that it asked for. A redirect by country would hide the Italian page from it.
 */
export function preferredLang(chosen: string | undefined, accepted: string | null): Lang {
  if (isLang(chosen)) {
    return chosen
  }

  return locale.detect(accepted, 'en')
}

/** Generate the same route pairs for Astro markup and standalone navigation. */
export function localizedPages(relative: (lang: Lang, slug?: string) => string) {
  return [
    { it: relative('it'), en: relative('en') },
    { it: relative('it', 'esplora'), en: relative('en', 'explore') },
    { it: relative('it', 'privacy'), en: relative('en', 'privacy') },
  ] as const
}

const pages = localizedPages((language, slug) => {
  const prefix = language === 'it' ? '' : '/en'

  return slug ? `${prefix}/${slug}` : prefix || '/'
})

/** Leave unknown locations and the requested 404 address untouched. */
export function switchedPath(links: readonly Record<Lang, string>[], path: string, current: Lang, next: Lang) {
  return (links.length ? links : pages).find((link) => link[current] === path)?.[next]
}

/** Localized home route. */
export const homePath = (lang: Lang) => pages[0][lang]
/** Localized map route. */
export const explorePath = (lang: Lang) => pages[1][lang]
/** True on the page of the map, in both languages. */
export const isExplore = (path: string) => path === explorePath('it') || path === explorePath('en')
/** Localized privacy route. */
export const privacyPath = (lang: Lang) => pages[2][lang]
/** The file that the host sends for an address without a page. */
export const missingPath = (lang: Lang) => (lang === 'it' ? '/404' : '/en/404')
