import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { dictionary, type Lang } from '@/i18n'
import { useNavigation } from '@/contexts/navigation-context'
import { decodeChange } from '@/lib/decode'
import { updateHead } from '@/lib/update-head'
import { explorePath, homePath, LANG_COOKIE, privacyPath } from '@/lib/locale'

type LanguageContextType = {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (typeof dictionary)[Lang]
}

const LanguageContext = createContext<LanguageContextType | null>(null)

type LanguageProviderProps = {
  children: ReactNode
  initialLang: Lang
}

export default function LanguageProvider({ children, initialLang }: LanguageProviderProps) {
  // The address decides the first language. After that, the switch in the header does.
  const [lang, setLangState] = useState<Lang>(initialLang)
  const { path, navigation } = useNavigation()

  const setLang = (next: Lang) => {
    if (next === lang) {
      return
    }

    decodeChange(
      () => flushSync(() => setLangState(next)),
      JSON.stringify(dictionary[lang]),
      JSON.stringify(dictionary[next])
    )
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`

    const pathOf = [homePath, explorePath, privacyPath].find((candidate) => candidate(lang) === path)

    // Both languages show the same page, so only the address changes. A page load
    // would build the 3D stage again and lose the scroll position.
    if (pathOf) {
      navigation.replace(pathOf(next))
    }
  }

  useEffect(() => {
    document.documentElement.lang = lang
    updateHead(path, lang)
  }, [lang, path])

  return <LanguageContext.Provider value={{ lang, setLang, t: dictionary[lang] }}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)

  if (ctx === null) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }

  return ctx
}
