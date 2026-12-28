import firstPaint from '../../public/theme.js?raw'
import type { ExplicitTheme } from './theme-preference'

export type Theme = ExplicitTheme
export type ThemePreference = Theme | 'auto'

export { DARK_QUERY, resolveTheme, THEME_KEY } from './theme-preference'

/** The classic first-paint script runs before the React island hydrates. */
export const THEME_SCRIPT = firstPaint
