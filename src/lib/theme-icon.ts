const symbols = {
  system: 'monitor',
  auto: 'monitor',
  light: 'sun',
  dark: 'moon',
} as const

/** Map both names for the system preference to the same decorative Lucide symbol. */
export function themeGlyph(theme: keyof typeof symbols) {
  return symbols[theme]
}
