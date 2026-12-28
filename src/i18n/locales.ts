import { createLocale } from './locale.ts'

/** Site language preferences and Intl formatters. */
export const locale = createLocale(['it', 'en'], 'it')
export type Lang = (typeof locale.languages)[number]

/** Validate a language from a cookie or request before looking up its copy. */
export const isLang = locale.isLocale
