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
import { localDestination, writeHistory } from '@/lib/browser-navigation'
import { homePath, isExplore } from '@/lib/locale'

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

  return isExplore(path) ? import('@/features/explore/explore') : null
}

/** Navigate between the map and home while ignoring stale asynchronous imports. */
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
  const pending = useRef(0)

  const navigation = useMemo<Navigation>(() => {
    const show = (path: string, Page?: ComponentType) => {
      shown.current = path
      setView((now) => ({ path, Page: Page ?? now.Page }))
    }

    return {
      prefetch: (path) => void loadPage(path),
      push: (path) => {
        const destination = localDestination(path)
        const load = loadPage(destination.pathname)
        const id = ++pending.current

        if (!load) {
          window.location.assign(destination.href)

          return
        }

        void load
          .then(({ default: Page }) => {
            if (id === pending.current) {
              writeHistory(destination, 'push')
              show(destination.pathname, Page)
            }
          })
          .catch(() => {
            if (id === pending.current) {
              window.location.assign(destination.href)
            }
          })
      },
      replace: (path) => {
        pending.current += 1
        writeHistory(`${path}${window.location.search}${window.location.hash}`, 'replace')
        show(path)
      },
    }
  }, [])

  useEffect(() => {
    /** The buttons of the browser. The new page has its language in the HTML, so it loads whole. */
    const onPop = () => {
      pending.current += 1

      if (window.location.pathname !== shown.current) {
        window.location.reload()
      }
    }

    window.addEventListener('popstate', onPop)

    return () => {
      pending.current += 1
      window.removeEventListener('popstate', onPop)
    }
  }, [])

  return <NavigationContext.Provider value={{ ...view, navigation }}>{children}</NavigationContext.Provider>
}

/** Read the active page and its navigation actions. */
export function useNavigation() {
  const context = useContext(NavigationContext)

  if (context === null) {
    throw new Error('useNavigation must be used within a NavigationProvider')
  }

  return context
}
