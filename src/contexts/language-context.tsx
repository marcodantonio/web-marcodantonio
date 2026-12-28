import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { getTranslations, loadLanguage, type Copy, type Lang } from '@/i18n'
import { useNavigation } from '@/contexts/navigation-context'
import { decodeChange } from '@/lib/decode'
import { updateHead } from '@/lib/update-head'
import { LANG_COOKIE, switchedPath } from '@/lib/locale'

type LanguageContextType = {
  lang: Lang
  setLang: (lang: Lang) => void
  t: Copy
}

const LanguageContext = createContext<LanguageContextType | null>(null)

type LanguageProviderProps = {
  children: ReactNode
  initialLang: Lang
}

function languageDestination(path: string, lang: Lang, next: Lang) {
  const links = Array.from(
    document.querySelectorAll<HTMLTemplateElement>('template[data-language-link]'),
    ({ dataset }) => ({
      it: dataset.it ?? '',
      en: dataset.en ?? '',
    })
  )

  return switchedPath(links, path, lang, next)
}

/** Keep the initial page language until the visitor switches it in place. */
export default function LanguageProvider({ children, initialLang }: LanguageProviderProps) {
  // The address decides the first language. After that, the switch in the header does.
  const [lang, setLangState] = useState<Lang>(initialLang)
  const { path, navigation } = useNavigation()
  const pending = useRef(0)

  // A page change also cancels a download or a transition waiting to commit.
  useLayoutEffect(() => {
    return () => {
      pending.current += 1
    }
  }, [path])

  const t = getTranslations(lang)
  const setLang = useCallback(
    (next: Lang) => {
      const request = ++pending.current

      if (next === lang) {
        return
      }

      const commit = () => {
        if (request !== pending.current) {
          return
        }

        const destination = languageDestination(path, lang, next)

        // Change the address and copy in one render without remounting the stage.
        flushSync(() => {
          setLangState(next)

          if (destination) {
            navigation.replace(destination)
          }
        })
        document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
      }

      // On a failed download keep the current page intact and allow a retry.
      void loadLanguage(next)
        .catch(() => null)
        .then((page) => {
          if (page && request === pending.current) {
            decodeChange(commit, JSON.stringify(t), JSON.stringify(page.copy))
          }
        })
    },
    [lang, navigation, path, t]
  )
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])

  useEffect(() => {
    document.documentElement.lang = lang
    updateHead(path, lang)
  }, [lang, path])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

/** Read the page language, its fixed catalog and the in-place switch. */
export function useLanguage() {
  const ctx = useContext(LanguageContext)

  if (ctx === null) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }

  return ctx
}
