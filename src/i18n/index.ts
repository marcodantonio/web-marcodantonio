import i18next from 'i18next'
import { bindTranslations, createCatalogInstaller, prepareCatalog } from './catalog.ts'
import { locale, type Lang } from './locales.ts'
import { resources, type Copy } from './resources.ts'

export { isLang, locale, type Lang, type Lang as Language } from './locales.ts'
export type { Copy, ErrorCode, Translations } from './resources.ts'

const island = typeof document !== 'undefined' && document.querySelector('astro-island') !== null
const initial = island ? [locale.preferred({ documentLanguage: document.documentElement.lang })] : undefined
const catalog = await prepareCatalog(resources, initial)

/** Read prepared copy synchronously or request a language without changing the active locale. */
export const { getTranslations, loadLanguage, loadLanguageResources } = bindTranslations(catalog)
export type TranslationBundle = Awaited<ReturnType<typeof loadLanguageResources>>

/** Install a requested bundle on the browser engine without changing its language. */
export const ensureLanguageResources = createCatalogInstaller(i18next, loadLanguageResources)

/** Keep the synchronous API for callers that index the prepared dictionary. */
export const dictionary: Record<Lang, Copy> = {
  get it() {
    return getTranslations('it')
  },
  get en() {
    return getTranslations('en')
  },
}

/** Text for the home page head, social preview and structured data. */
export const getHomeSeo = (lang: Lang) => catalog.read(lang).seo
