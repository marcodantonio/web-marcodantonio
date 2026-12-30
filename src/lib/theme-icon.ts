const symbols = {
  system: 'monitor',
  light: 'sun',
  dark: 'moon',
} as const

/** Map each preference to the same decorative Lucide symbol. */
export function themeGlyph(theme: keyof typeof symbols) {
  return symbols[theme]
}
