import { createLanguagePaths } from './locale-paths.ts'
import { locale } from './locales.ts'

/** Document paths in the languages of this site. */
export const { languagePaths, documentPathname, languageHref, localReturnPath } = createLanguagePaths(locale)
