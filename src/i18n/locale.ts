const tags = { it: 'it-IT', en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' } as const

/** Keep URL and stored values strict. Only browser preferences accept regional language tags. */
export function createLocale<L extends keyof typeof tags>(languages: readonly L[], fallback: NoInfer<L>) {
  const supported = new Set<string>(languages)
  const isLocale = (value: unknown): value is L => typeof value === 'string' && supported.has(value)
  const resolve = (value: unknown): L => (isLocale(value) ? value : fallback)

  /** Preserve header order. Some sites choose an international language on the first unsupported range. */
  function detect(header: string | null | undefined, firstUnsupported?: L): L {
    if (!header) {
      return fallback
    }

    for (const range of header.split(',')) {
      if (/;\s*q\s*=\s*0(?:\.0*)?\s*$/iu.test(range)) {
        continue
      }

      const language = range.trim().toLowerCase().split(/[;-]/u)[0]

      if (isLocale(language)) {
        return language
      }

      if (firstUnsupported) {
        return language === '*' ? fallback : firstUnsupported
      }
    }

    return fallback
  }

  const tag = (language: L) => tags[language]
  const number = (language: L, value: number, options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(tag(language), options).format(value)
  const date = (language: L, value: Date, options?: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag(language), options).format(value)

  return { languages, fallback, isLocale, resolve, detect, tag, number, date }
}
