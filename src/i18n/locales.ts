import { fallback, languages } from './languages.ts'
import { createLocale } from './locale.ts'

/** Language preferences and Intl formatters of this site. */
export const locale = createLocale(languages, fallback)
export type Language = (typeof languages)[number]
