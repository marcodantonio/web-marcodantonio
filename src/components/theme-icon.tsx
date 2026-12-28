import { Monitor, Moon, Sun, type IconProps } from './ui/icons'
import { themeGlyph } from '../lib/theme-icon'

const glyphs = { monitor: Monitor, moon: Moon, sun: Sun }

type ThemeIconProps = Omit<IconProps, 'ref'> & { theme: Parameters<typeof themeGlyph>[0] }

/** Theme controls provide their own accessible text. */
export function ThemeIcon({ theme, ...props }: ThemeIconProps) {
  const Icon = glyphs[themeGlyph(theme)]

  return <Icon {...props} aria-hidden="true" />
}
