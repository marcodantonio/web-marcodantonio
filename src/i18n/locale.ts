const tags = { it: 'it-IT', en: 'en-US', fr: 'fr-FR', de: 'de-DE', es: 'es-ES' } as const

/** Parse the primary subtag without mapping unknown languages to the project default. */
export function primaryLanguage(value: string | null | undefined) {
  return /^([a-z]{1,8})(?:-[a-z0-9]{1,8})*$/iu.exec(value?.trim() ?? '')?.[1]?.toLowerCase()
}

/** The languages of one site. Shared modules receive them from the site and never import them. */
export type LocalePolicy<L extends string> = {
  languages: readonly L[]
  fallback: L
  isLocale(value: unknown): value is L
  resolve(value: unknown): L
  preferred(input: { route?: unknown; stored?: unknown; documentLanguage?: string | null; accepted?: string | null }): L
}

/** Keep URL and stored values strict. Only browser preferences accept regional language tags. */
export function createLocale<L extends keyof typeof tags>(languages: readonly L[], fallback: NoInfer<L>) {
  const supported = new Set<string>(languages)
  const isLocale = (value: unknown): value is L => typeof value === 'string' && supported.has(value)
  const resolve = (value: unknown): L => (isLocale(value) ? value : fallback)

  /** Higher quality wins. The first matching range wins a tie. */
  function detect(header: string | null | undefined): L {
    let best = fallback
    let quality = 0

    for (const range of header?.split(',') ?? []) {
      const match =
        /^\s*([a-z]{1,8}(?:-[a-z0-9]{1,8})*|\*)\s*(?:;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/iu.exec(range)
      const language = match?.[1]?.toLowerCase().split('-')[0]
      const weight = Number(match?.[2] ?? 1)

      if (!language || weight <= quality) {
        continue
      }

      if (!isLocale(language)) continue
      best = language
      quality = weight
    }

    return best
  }

  /** Route and stored choices are canonical codes. The document and browser may use regional tags. */
  function preferred(input: {
    route?: unknown
    stored?: unknown
    documentLanguage?: string | null
    accepted?: string | null
  }): L {
    if (isLocale(input.route)) {
      return input.route
    }

    if (isLocale(input.stored)) {
      return input.stored
    }

    const language = primaryLanguage(input.documentLanguage)

    return isLocale(language) ? language : detect(input.accepted)
  }

  const tag = (language: L) => tags[language]
  const number = (language: L, value: number, options?: Intl.NumberFormatOptions) =>
    new Intl.NumberFormat(tag(language), options).format(value)
  const date = (language: L, value: Date, options?: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag(language), options).format(value)

  return { languages, fallback, isLocale, resolve, detect, preferred, tag, number, date }
}
