import { locale } from './locales.ts'

/** The dictionaries that a page needs before its first read. */
export const pageLanguages = (documentLanguage: string) => [locale.preferred({ documentLanguage })]
