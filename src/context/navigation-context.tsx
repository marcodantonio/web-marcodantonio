import {
  createContext,
  type ComponentType,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { homePath, isExplore } from '@/lib/locale'
import { titleOf } from '@/lib/seo'

type Navigation = {
  /** Loads the page of an address early. */
  prefetch: (path: string) => void
  /** Opens another page without a page load, so the way between the site and the map continues. */
  push: (path: string) => void
  /** Changes the address of the page on screen. */
  replace: (path: string) => void
}
type NavigationContextType = { path: string; Page: ComponentType; navigation: Navigation }

const NavigationContext = createContext<NavigationContextType | null>(null)

/** The two pages that open without a page load. All the other links are normal ones. */
const loadPage = (path: string): Promise<{ default: ComponentType }> | null => {
  if (path === homePath('it') || path === homePath('en')) {
    return import('@/components/site-content')
  }

  return isExplore(path) ? import('@/components/explore/explore') : null
}

export default function NavigationProvider({
  path: first,
  page,
  children,
}: {
  path: string
  page: ComponentType
  children: ReactNode
}) {
  const [view, setView] = useState({ path: first, Page: page })
  const shown = useRef(first)

  const navigation = useMemo<Navigation>(() => {
    const show = (path: string, Page?: ComponentType) => {
      shown.current = path
      document.title = titleOf(path) ?? document.title
      setView((now) => ({ path, Page: Page ?? now.Page }))
    }

    return {
      prefetch: (path) => void loadPage(path),
      push: (path) => {
        loadPage(path)!
          .then(({ default: Page }) => {
            window.history.pushState(null, '', path)
            show(path, Page)
          })
          .catch(() => window.location.assign(path))
      },
      replace: (path) => {
        window.history.replaceState(null, '', `${path}${window.location.search}${window.location.hash}`)
        show(path)
      },
    }
  }, [])

  useEffect(() => {
    /** The buttons of the browser. The new page has its language in the HTML, so it loads whole. */
    const onPop = () => {
      if (window.location.pathname !== shown.current) {
        window.location.reload()
      }
    }

    window.addEventListener('popstate', onPop)

    return () => window.removeEventListener('popstate', onPop)
  }, [])

  return <NavigationContext.Provider value={{ ...view, navigation }}>{children}</NavigationContext.Provider>
}

export function useNavigation() {
  const context = useContext(NavigationContext)

  if (context === null) {
    throw new Error('useNavigation must be used within a NavigationProvider')
  }

  return context
}
