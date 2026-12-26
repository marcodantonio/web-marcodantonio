import { DARK_QUERY } from './theme-preference'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'auto'

export const THEME_KEY = 'theme'
export { DARK_QUERY }

export function resolveTheme(preference: ThemePreference, systemDark: boolean): Theme {
  if (preference === 'auto') {
    return systemDark ? 'dark' : 'light'
  }

  return preference
}

/** Runs before first paint: a stored or system theme never flashes. */
export const THEME_SCRIPT = `try{var p=localStorage.getItem("${THEME_KEY}");var d=p==="dark"||(p!=="light"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}`
