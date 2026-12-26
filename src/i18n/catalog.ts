import { createInstance, type ResourceLanguage } from 'i18next'

type TranslationValue = string | readonly TranslationValue[] | TranslationResource
type TranslationResource = { readonly [key: string]: TranslationValue }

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

  function initialize(language: L) {
    const engine = createInstance()
    void engine.init({
      initAsync: false,
      resources: {},
      supportedLngs,
      lng: language,
      fallbackLng: false,
      interpolation: {
        escapeValue: false,
        skipOnVariables: true,
        ...(options.defaults && { prefix: '{', suffix: '}', defaultVariables: options.defaults }),
      },
    })

    return engine
  }

  let engine: ReturnType<typeof createInstance> | undefined

  return (language: L) => {
    checkLanguage(languages, language, options.unsupported)

    engine ??= initialize(language)

    if (!engine.hasResourceBundle(language, 'translation')) {
      engine.addResourceBundle(language, 'translation', resource(languages[language]))
    }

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
export function createCatalog<L extends string, T extends TranslationResource>(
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
export function createCatalogLoader<L extends string, T extends TranslationResource>(
  loaders: Record<L, () => Promise<T>>
) {
  const pending = new Map<L, Promise<T>>()

  return async (language: L) => {
    checkLanguage(loaders, language, 'Unsupported catalog language')

    let request = pending.get(language)

    if (!request) {
      request = loaders[language]().finally(() => pending.delete(language))
      pending.set(language, request)
    }

    return translationBundle(await request)
  }
}
