import { mountTheme } from '@/lib/theme-controls'
import type { ExplicitTheme as Theme, ThemePreference } from '@/lib/theme-preference'

/** Notify the scene without letting its lighting overwrite the visitor's preference. */
export function bindPalette(change: (value: ThemePreference) => void) {
  let previous: Theme | undefined
  let mode: ThemePreference | undefined
  return mountTheme((choice, palette) => {
    if (mode !== undefined && choice !== mode) change(choice)
    if (palette !== previous || choice !== mode) {
      previous = palette
      mode = choice
      window.dispatchEvent(new Event('portfolio:theme'))
    }
  })
}
