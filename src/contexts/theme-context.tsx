import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { resolveTheme, THEME_KEY, type Theme, type ThemePreference } from '@/lib/theme'
import {
  explicitTheme,
  preferenceStorage,
  systemDark,
  watchStoredTheme,
  watchSystemTheme,
} from '@/lib/theme-preference'

type ThemeContextType = {
  /** The theme on screen. */
  theme: Theme
  /** What the visitor chose. "auto" follows the system. */
  preference: ThemePreference
  setPreference: (next: ThemePreference) => void
  /** A page with its own day and night gives its theme while the visitor chose "auto". Null gives it back. */
  lend: (theme: Theme | null) => void
}

const ThemeContext = createContext<ThemeContextType | null>(null)
const CHANGE = 'theme:change'

let temporary: ThemePreference | undefined

function readPreference(): ThemePreference {
  return temporary ?? explicitTheme(preferenceStorage.get(THEME_KEY)) ?? 'auto'
}

function subscribe(onChange: () => void) {
  const detach = watchStoredTheme(() => {
    temporary = undefined
    onChange()
  })
  window.addEventListener(CHANGE, onChange)

  return () => {
    detach()
    window.removeEventListener(CHANGE, onChange)
  }
}

function setPreference(next: ThemePreference) {
  temporary = preferenceStorage.set(THEME_KEY, next) ? undefined : next
  window.dispatchEvent(new Event(CHANGE))
}

export default function ThemeContextProvider({ children }: { children: ReactNode }) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'auto' as const)
  const dark = useSyncExternalStore(watchSystemTheme, systemDark, () => true)
  const [lent, lend] = useState<Theme | null>(null)
  const theme = (preference === 'auto' && lent) || resolveTheme(preference, dark)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  return <ThemeContext.Provider value={{ theme, preference, setPreference, lend }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const context = useContext(ThemeContext)

  if (context === null) {
    throw new Error('useTheme must be used within a ThemeContextProvider')
  }

  return context
}
