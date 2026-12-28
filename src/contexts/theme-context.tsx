import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { Theme, ThemePreference } from '@/lib/theme'
import {
  applyDocumentTheme,
  createThemePreference,
  resolveTheme,
  systemDark,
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
const store = createThemePreference('auto')

/** Combine the saved preference with the page and system palettes. */
export default function ThemeContextProvider({ children }: { children: ReactNode }) {
  const preference = useSyncExternalStore(store.subscribe, store.getSnapshot, () => 'auto' as const)
  const dark = useSyncExternalStore<boolean | null>(watchSystemTheme, systemDark, () => null)
  const hydrating = dark === null
  const [lent, lend] = useState<Theme | null>(null)
  const theme = (preference === 'auto' && lent) || resolveTheme(preference, dark ?? true)

  useLayoutEffect(() => {
    // During hydration the pre-paint script already knows the browser's theme.
    if (!hydrating) {
      applyDocumentTheme(theme)
    }
  }, [hydrating, theme])

  return (
    <ThemeContext.Provider value={{ theme, preference, setPreference: store.set, lend }}>
      {children}
    </ThemeContext.Provider>
  )
}

/** Access the current page palette and the saved preference. */
export function useTheme() {
  const context = useContext(ThemeContext)

  if (context === null) {
    throw new Error('useTheme must be used within a ThemeContextProvider')
  }

  return context
}
