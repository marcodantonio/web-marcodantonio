import { createInstance, type ResourceLanguage } from 'i18next'

function translationBundle<T extends object>(translation: T) {
  return { translation }
}

function checkLanguage(languages: object, language: string, message: string) {
  if (!Object.hasOwn(languages, language)) {
    throw new RangeError(message)
  }
}

/** Bind each lookup to its own language without changing the engine's active locale. */
function createResolver<L extends string, T extends object>(
  languages: Record<L, T>,
  resource: (value: T) => ResourceLanguage,
  options: { empty: string; unsupported: string; defaults?: Record<string, string> }
) {
  const supportedLngs = Object.keys(languages)
  const [first] = supportedLngs

  if (!first) {
    throw new RangeError(options.empty)
  }

  const resources = Object.fromEntries(
    supportedLngs.map((language) => [language, translationBundle(resource(languages[language as L]))])
  )
  const engine = createInstance()
  void engine.init({
    initAsync: false,
    resources,
    supportedLngs,
    lng: first,
    fallbackLng: false,
    interpolation: {
      escapeValue: false,
      skipOnVariables: true,
      ...(options.defaults && { prefix: '{', suffix: '}', defaultVariables: options.defaults }),
    },
  })

  return (language: L) => {
    checkLanguage(languages, language, options.unsupported)

    return engine.getFixedT(language)
  }
}

/** Return a plain-text translator for individual keys in the request language. */
export function serverCatalog<L extends string>(languages: Record<L, ResourceLanguage>) {
  return createResolver(languages, (value) => value, {
    empty: 'A server catalog needs a language',
    unsupported: 'Unsupported server language',
  })
}

/** Resolve a typed catalog synchronously from bundled resources. */
export function createCatalog<L extends string, T extends object>(
  languages: Record<L, T>,
  defaults?: Record<string, string>
): (language: L) => T {
  const resolve = createResolver(languages, (content) => ({ content }), {
    empty: 'A translation catalog needs at least one language',
    unsupported: 'Unsupported catalog language',
    defaults: defaults ?? {},
  })
  const cache = new Map<L, T>()

  return (language) => {
    const cached = cache.get(language)

    if (cached) {
      return cached
    }

    const translate = resolve(language)
    const result = translate('content', { returnObjects: true, skipInterpolation: !defaults }) as T
    cache.set(language, result)

    return result
  }
}

/** Load one language on demand for an existing i18next instance. */
export function createCatalogLoader<L extends string, T extends object>(loaders: Record<L, () => Promise<T>>) {
  return async (language: L) => {
    checkLanguage(loaders, language, 'Unsupported catalog language')

    return translationBundle(await loaders[language]())
  }
}
