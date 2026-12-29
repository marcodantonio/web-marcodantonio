import i18next, { type i18n, type ThirdPartyModule } from 'i18next'
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { createCatalogInstaller, initializeCatalog } from './catalog'
import { ensureLanguageResources, getTranslations, loadLanguageResources, locale, type Language } from './index'
import { translationStore } from './translation-store'

type TranslationTree = {
  instance: i18n
  ensure?: (language: Language) => Promise<void>
}

const TranslationContext = createContext<TranslationTree | null>(null)

type ProviderProps = { children: ReactNode } & ({ i18n: i18n; language?: never } | { language: Language; i18n?: never })

/** Use an explicit engine or bind an isolated React tree to already prepared copy. */
export function I18nextProvider({ i18n: provided, language, children }: ProviderProps) {
  const tree = useMemo<TranslationTree>(() => {
    if (language === undefined) {
      return { instance: provided }
    }

    const engine = initializeCatalog(language, locale.languages)
    engine.addResourceBundle(language, 'translation', getTranslations(language))

    return { instance: engine, ensure: createCatalogInstaller(engine, loadLanguageResources) }
  }, [provided, language])

  return <TranslationContext.Provider value={tree}>{children}</TranslationContext.Provider>
}

/** Observe the client instance before its first lazy bundle arrives. */
export const initReactI18next: ThirdPartyModule = {
  type: '3rdParty',
  init: translationStore,
}

/** Follow the active language or keep a widget pinned to one language. */
export function useTranslation(_namespace?: undefined, options?: { lng: string }) {
  const tree = useContext(TranslationContext)
  const store = translationStore(tree?.instance ?? null)
  const pinned = options?.lng
  const snapshot = pinned === undefined ? store.snapshot : store.pinnedSnapshot
  const { catalog, language: activeLanguage } = useSyncExternalStore(store.subscribe, snapshot, snapshot)
  const language = pinned ?? activeLanguage

  const ensure = tree?.ensure ?? (catalog.instance === i18next ? ensureLanguageResources : undefined)

  useEffect(() => {
    if (ensure && locale.isLocale(pinned)) {
      void ensure(pinned).catch((error: unknown) => {
        console.error('Pinned language resource load failed', error)
      })
    }
  }, [catalog, ensure, pinned])

  return useMemo(
    () => ({ i18n: catalog.instance, t: catalog.instance.getFixedT(language, 'translation') }),
    [catalog, language]
  )
}
