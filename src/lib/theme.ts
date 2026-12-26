import { DARK_QUERY } from './theme-preference'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'auto'

/** Preference key shared by the first paint and React. */
export const THEME_KEY = 'theme'
export { DARK_QUERY }

/** Resolve automatic mode against the current system preference. */
export function resolveTheme(preference: ThemePreference, systemDark: boolean): Theme {
  if (preference === 'auto') {
    return systemDark ? 'dark' : 'light'
  }

  return preference
}

/** Runs before first paint: a stored or system theme never flashes. */
export const THEME_SCRIPT = `(() => {
  let preference
  let dark = false

  try {
    preference = localStorage.getItem("${THEME_KEY}")
  } catch {
    preference = "auto"
  }

  if (preference === "dark" || preference === "light") {
    document.documentElement.dataset.theme = preference
    return
  }

  try {
    dark = matchMedia("${DARK_QUERY}").matches
  } catch {
    dark = false
  }

  document.documentElement.dataset.theme = dark ? "dark" : "light"
})()`
