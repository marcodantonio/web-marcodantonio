import { bindTranslations, prepareDocumentCatalog } from './catalog.ts'
import { locale, type Lang } from './locales.ts'
import { resources } from './resources.ts'

export { isLang, locale, type Lang, type Lang as Language } from './locales.ts'
export type { Copy, ErrorCode, Translations } from './resources.ts'

const catalog = await prepareDocumentCatalog(resources, (documentLanguage) => [locale.preferred({ documentLanguage })])

/** Read prepared copy synchronously or request a language without changing the active locale. */
export const { getTranslations, loadLanguage, loadLanguageResources, installOn, createTranslationTree } =
  bindTranslations(catalog)
export type TranslationBundle = Awaited<ReturnType<typeof loadLanguageResources>>

/** Text for the home page head, social preview and structured data. */
export const getHomeSeo = (lang: Lang) => catalog.read(lang).seo
