import { createInstance, type i18n, type ResourceLanguage, type TFunction } from 'i18next'

type TranslationValue = string | readonly TranslationValue[] | TranslationResource
export type TranslationResource = { readonly [key: string]: TranslationValue }
type CatalogOptions = {
  instance?: i18n
  fallback?: string
  onMissing?: () => void
  defaults?: Record<string, string>
}

const namespace = 'translation'
const contentKey = 'content'

/** Start an empty, synchronous engine. Only the SPA supplies its own instance and fallback. */
export function initializeCatalog(
  language: string,
  supportedLngs: readonly string[],
  options: CatalogOptions = {}
): i18n {
  const fallback = options.fallback

  if (!supportedLngs.includes(language) || (fallback !== undefined && !supportedLngs.includes(fallback))) {
    throw new RangeError('Unsupported catalog language')
  }

  const instance = options.instance ?? createInstance()
  void instance.init({
    initAsync: false,
    resources: {},
    lng: language,
    supportedLngs,
    fallbackLng: fallback ?? false,
    ...(options.onMissing && {
      parseMissingKeyHandler(key: string, value?: string) {
        options.onMissing?.()

        return value ?? key
      },
    }),
    interpolation: {
      escapeValue: false,
      ...(options.defaults && { prefix: '{', suffix: '}', defaultVariables: options.defaults }),
    },
  })

  return instance
}

function checkLanguage(languages: object, language: string, message: string) {
  if (!Object.hasOwn(languages, language)) {
    throw new RangeError(message)
  }
}

function cachedByLanguage<L extends string, T>(resolve: (language: L) => T) {
  const values = new Map<L, T>()

  return (language: L) => {
    const cached = values.get(language)

    if (cached !== undefined) {
      return cached
    }

    const result = resolve(language)
    values.set(language, result)

    return result
  }
}

// Astro may wrap the same immutable dictionary in a new object for each static page.
const serverTranslators = new WeakMap<ResourceLanguage, Map<string, TFunction>>()

/** Keep fixed translators local to a render unless it has just one immutable source. */
export function serverCatalog<L extends string>(languages: Record<L, ResourceLanguage>) {
  const supported = Object.keys(languages)

  if (!supported.length) {
    throw new RangeError('A server catalog needs a language')
  }

  let engine: i18n | undefined

  return cachedByLanguage((language: L): TFunction => {
    checkLanguage(languages, language, 'Unsupported server language')
    const source = languages[language]
    const shared = supported.length === 1 ? serverTranslators.get(source) : undefined
    const previous = shared?.get(language)

    if (previous) {
      return previous
    }

    engine ??= initializeCatalog(language, supported)
    engine.addResourceBundle(language, namespace, source)
    const translate = engine.getFixedT(language, namespace)

    if (supported.length === 1) {
      serverTranslators.set(source, (shared ?? new Map<string, TFunction>()).set(language, translate))
    }

    return translate
  })
}

/** One lazy i18next store per catalog, including when islands import more languages later. */
function dictionary<T extends TranslationResource>(supported: string[], defaults?: Record<string, string>) {
  let engine: i18n | undefined

  return (language: string, content: T): T => {
    engine ??= initializeCatalog(language, supported, defaults ? { defaults } : {})
    engine.addResourceBundle(language, namespace, { [contentKey]: content })

    // The store already copied the resource. Only interpolated catalogs need a recursive lookup.
    if (!defaults) {
      return engine.getResource(language, namespace, contentKey) as T
    }

    // Separate nested keys with the unit separator so dots and colons remain literal.
    return engine.t(contentKey, { lng: language, returnObjects: true, keySeparator: '\u001f', nsSeparator: false }) as T
  }
}

/** Resolve a typed catalog synchronously from bundled resources. */
export function createCatalog<L extends string, T extends TranslationResource>(
  languages: Record<L, T> | (() => Record<L, T>),
  defaults?: Record<string, string>
): (language: L) => T {
  if (typeof languages === 'function') {
    let read: ((language: L) => T) | undefined

    return (language) => {
      read ??= createCatalog<L, T>(languages(), defaults)

      return read(language)
    }
  }

  const supported = Object.keys(languages)

  if (!supported.length) {
    throw new RangeError('A translation catalog needs at least one language')
  }

  const resolve = dictionary<T>(supported, defaults)

  return cachedByLanguage((language: L) => {
    checkLanguage(languages, language, 'Unsupported catalog language')

    return resolve(language, languages[language])
  })
}

/** Publish a request before calling the loader. Never retain a rejected promise. */
export function createLanguageLoader<L extends string, T>(
  start: (language: L) => T | Promise<T>,
  retain = true
): (language: L) => Promise<T> {
  const requests = new Map<L, Promise<T>>()

  return (language: L) => {
    const existing = requests.get(language)

    if (existing) {
      return existing
    }

    const request = Promise.resolve().then(() => start(language))
    requests.set(language, request)
    const release = () => requests.delete(language)
    void request.then(retain ? undefined : release, release)

    return request
  }
}

type Loaders<L extends string, T> = Record<L, () => Promise<T>>

/** Publish synchronous reads only after import and conversion both succeed. */
function resourceStore<L extends string, T, R>(loaders: Loaders<L, T>, convert: (language: L, source: T) => R) {
  const ready = new Map<L, R>()
  const load = createLanguageLoader(async (language: L) => {
    checkLanguage(loaders, language, 'Unsupported catalog language')
    const result = convert(language, await loaders[language]())
    ready.set(language, result)

    return result
  })

  function read(language: L) {
    const result = ready.get(language)

    if (result === undefined) {
      throw new RangeError('Catalog language is not ready')
    }

    return result
  }

  return { load, read }
}

/** Share imported bundles with i18next installers without initializing a second engine. */
export function createCatalogLoader<L extends string, T extends TranslationResource>(loaders: Loaders<L, T>) {
  const store = resourceStore(loaders, (_, translation) => ({ translation }))

  return Object.assign(store.load, { read: (language: L) => store.read(language).translation })
}

/** Prepare only the requested dictionaries before a synchronous island render. */
export function createDeferredCatalog<L extends string, T extends TranslationResource>(
  loaders: Loaders<L, T>,
  defaults?: Record<string, string>
) {
  return resourceStore(loaders, dictionary<T>(Object.keys(loaders), defaults))
}

/** Islands opt into selected languages. Standalone renders can read any language synchronously. */
export async function prepareCatalog<L extends string, T extends TranslationResource>(
  loaders: Loaders<L, T>,
  initial?: readonly NoInfer<L>[],
  defaults?: Record<string, string> | 'source'
) {
  if (initial || defaults === 'source') {
    // Consumers with their own i18next engine install the imported object directly.
    const catalog =
      defaults === 'source' ? resourceStore(loaders, (_, source) => source) : createDeferredCatalog(loaders, defaults)
    const languages = initial ?? (Object.keys(loaders) as L[])

    for (const language of languages) {
      checkLanguage(loaders, language, 'Unsupported catalog language')
    }

    await Promise.all(languages.map(catalog.load))

    return catalog
  }

  const languages = Object.keys(loaders) as L[]
  const entries = await Promise.all(languages.map(async (lang) => [lang, await loaders[lang]()] as const))
  const read = createCatalog<L, T>(() => Object.fromEntries(entries) as Record<L, T>, defaults)

  return { read, load: createLanguageLoader(read) }
}

/** Keep page metadata in the bundle while giving every consumer the same fixed dictionary. */
export function bindTranslations<L extends string, B extends { translation: TranslationResource }>(catalog: {
  read: (language: L) => B
  load: (language: L) => Promise<B>
}) {
  const getTranslations = (language: L): B['translation'] => catalog.read(language).translation
  const loadLanguageResources = Object.assign(catalog.load, { read: getTranslations })
  const loadLanguage = createLanguageLoader((language: L) =>
    loadLanguageResources(language).then((bundle): B['translation'] => bundle.translation)
  )

  return { getTranslations, loadLanguage, loadLanguageResources }
}

/** Reuse imported data but let each instance own its installed bundles, including removal and reloading. */
export function createCatalogInstaller<L extends string>(
  engine: i18n,
  load: (language: L) => Promise<{ translation: ResourceLanguage }>
) {
  const install = createLanguageLoader(async (language: L) => {
    const bundle = await load(language)

    if (!engine.hasResourceBundle(language, namespace)) {
      engine.addResourceBundle(language, namespace, bundle.translation)
    }
  }, false)

  return (language: L) => (engine.hasResourceBundle(language, namespace) ? Promise.resolve() : install(language))
}

type CatalogPage = {
  documentElement: { lang: string }
  querySelector: (selector: string) => unknown
}

/** Undefined prepares all languages on the server. An empty list defers loading to app bootstrap. */
export function initialLanguages<L extends string>(
  ...args:
    | [mode: 'deferred', select?: undefined, page?: CatalogPage | null]
    | [mode: 'document' | 'astro', select: (tag: string) => L[], page?: CatalogPage | null]
) {
  const [mode, select, page = (globalThis as { document?: CatalogPage }).document] = args

  if (!page || (mode === 'astro' && !page.querySelector('astro-island, meta[name="astro-view-transitions-enabled"]'))) {
    return undefined
  }

  return mode === 'deferred' ? [] : select(page.documentElement.lang)
}
