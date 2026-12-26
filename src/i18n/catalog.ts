import { createInstance } from 'i18next'

/**
 * Resolve a typed catalog synchronously from bundled resources. Each lookup
 * fixes the locale so concurrent server requests never change each other's language.
 */
export function createCatalog<L extends string, T extends object>(
  languages: Record<L, T>,
  defaults?: Record<string, string>
): (language: L) => T {
  const supportedLngs = Object.keys(languages)
  const [first] = supportedLngs

  if (!first) {
    throw new RangeError('A translation catalog needs at least one language')
  }

  const resources = Object.fromEntries(
    supportedLngs.map((language) => [language, { translation: { content: languages[language as L] } }])
  )
  const engine = createInstance()
  void engine.init({
    initAsync: false,
    resources,
    supportedLngs,
    lng: first,
    fallbackLng: false,
    interpolation: {
      prefix: '{',
      suffix: '}',
      escapeValue: false,
      defaultVariables: defaults ?? {},
    },
  })
  const cache = new Map<L, T>()

  return (language) => {
    if (!Object.hasOwn(languages, language)) {
      throw new RangeError('Unsupported catalog language')
    }

    const cached = cache.get(language)

    if (cached) {
      return cached
    }

    const translate = engine.getFixedT(language)
    const result = translate('content', { returnObjects: true, skipInterpolation: !defaults }) as T
    cache.set(language, result)

    return result
  }
}
