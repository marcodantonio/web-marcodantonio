import { bindTranslations, prepareDocumentCatalog } from './catalog.ts'
import { pageLanguages } from './page-languages.ts'
import { defaults, resources } from './resources.ts'

export { locale, type Language } from './locales.ts'
export type { Translations } from './resources.ts'

const catalog = await prepareDocumentCatalog(resources, pageLanguages, defaults)

/** Read prepared copy synchronously or request a language without changing the active locale. */
export const { getTranslations, loadLanguage, loadLanguageResources, installOn, createTranslationTree } =
  bindTranslations(catalog)
export type TranslationBundle = Awaited<ReturnType<typeof loadLanguageResources>>
