import { languageHref } from '../i18n/language-paths.ts'
import type { Language } from '../i18n/locales.ts'

/** Generate the same route pairs for Astro markup and standalone navigation. */
export function localizedPages(relative: (lang: Language, slug?: string) => string) {
  return [
    { it: relative('it'), en: relative('en') },
    { it: relative('it', 'explore'), en: relative('en', 'explore') },
    { it: relative('it', 'privacy'), en: relative('en', 'privacy') },
  ] as const
}

const pages = localizedPages((language, slug) => languageHref('/' + (slug ?? ''), language))

/** Leave unknown locations and the requested 404 address untouched. */
export function switchedPath(
  links: readonly Record<Language, string>[],
  path: string,
  current: Language,
  next: Language
) {
  return (links.length ? links : pages).find((link) => link[current] === path)?.[next]
}

/** Localized home route. */
export const homePath = (lang: Language) => pages[0][lang]
/** Localized map route. */
export const explorePath = (lang: Language) => pages[1][lang]
/** True on the page of the map, in both languages. */
export const isExplore = (path: string) => path === explorePath('it') || path === explorePath('en')
/** Localized privacy route. */
export const privacyPath = (lang: Language) => pages[2][lang]
/** The file that the host sends for an address without a page. */
export const missingPath = (lang: Language) => '/' + lang + '/404'
