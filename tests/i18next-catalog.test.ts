import { createInstance } from 'i18next'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import {
  bindTranslations,
  createCatalog,
  createCatalogInstaller,
  createCatalogLoader,
  createDeferredCatalog,
  createLanguageLoader,
  initialLanguages,
  initializeCatalog,
  prepareCatalog,
  serverCatalog,
} from '../src/i18n/catalog'

describe('i18next catalogs', () => {
  it('shares selected imports and exposes only ready, fixed-language copy to synchronous readers', async () => {
    const italian = vi.fn(async () => ({ title: 'Ciao {name}' }))
    const english = vi.fn(async () => ({ title: 'Hello {name}' }))
    english.mockRejectedValueOnce(new Error('offline'))
    const page = createDeferredCatalog({ it: italian, en: english }, { name: 'A & B' })
    expect(() => page.read('it')).toThrow()
    expect(italian).not.toHaveBeenCalled()
    const first = page.load('it')
    expect(page.load('it')).toBe(first)
    expect(await first).toEqual({ title: 'Ciao A & B' })
    expect(english).not.toHaveBeenCalled()
    await expect(page.load('en')).rejects.toThrow('offline')
    expect(() => page.read('en')).toThrow()
    expect(await page.load('en')).toEqual({ title: 'Hello A & B' })
    expect(page.read('it')).toBe(await first)
    expect(await page.load('it')).toBe(page.read('it'))
    expect(italian).toHaveBeenCalledOnce()
    expect(english).toHaveBeenCalledTimes(2)
    const unknown = createDeferredCatalog<string, { title: string }>({ it: italian })
    await expect(unknown.load('constructor')).rejects.toThrow(RangeError)
  })

  it('requires nested text resources for synchronous and lazy catalogs', () => {
    type Invalid = { it: { title: number } }
    expectTypeOf<Invalid>().not.toMatchTypeOf<Parameters<typeof createCatalog>[0]>()
    expectTypeOf<{ it: () => Promise<Invalid> }>().not.toMatchTypeOf<Parameters<typeof createCatalogLoader>[0]>()
  })

  it('uses the requested language even when server renders alternate and repeat', () => {
    const it = { title: 'Ciao {name}', steps: [{ label: 'Primo' }, { label: 'Secondo' }] }
    const en = { title: 'Hello {name}', steps: [{ label: 'First' }, { label: 'Second' }] }
    const read = createCatalog({ it, en })
    const first = read('it')
    expect(first).toEqual(it)
    expect(read('en')).toEqual(en)
    expect(read('it')).toBe(first)
    expect(first).toEqual(it)
  })

  it('interpolates known details in nested lists without interpreting the replacement itself', () => {
    const source = { heading: '{name} & {name}', body: [{ lines: ['{owner}', '{contact}', '{later}'] }] }
    const read = createCatalog({ it: source }, { name: 'A & B', owner: '{contact}', contact: 'help@example.test' })
    expect(read('it')).toEqual({
      heading: 'A & B & A & B',
      body: [{ lines: ['{contact}', 'help@example.test', '{later}'] }],
    })
    expect(source.heading).toBe('{name} & {name}')
  })

  it('rejects unknown languages without falling back to the last selected language', () => {
    const read = createCatalog<string, { title: string }>({ it: { title: 'Pagina' } })
    expect(() => read('en')).toThrow(RangeError)
    expect(() => read('constructor')).toThrow(RangeError)
    expect(() => createCatalog({})).toThrow(RangeError)
  })

  it('resolves individual keys with double braces and no recursive interpolation', () => {
    const read = serverCatalog({ en: { title: 'Hello {{name}}' }, it: { title: 'Ciao {{name}}' } })
    const english = read('en')
    expect(read('it')('title', { name: 'A & B' })).toBe('Ciao A & B')
    expect(english('title', { name: '{{value}}', value: 'nested' })).toBe('Hello {{value}}')
    expect(() => serverCatalog({})).toThrow('A server catalog needs a language')
    const single = serverCatalog<string>({ it: { title: 'Pagina' } })
    expect(() => single('constructor')).toThrow('Unsupported server language')
  })

  it('defers bundled resources until a supported language is requested', () => {
    let reads = 0
    const read = createCatalog<string, { title: string }>({
      get it() {
        reads += 1

        return { title: 'Pagina' }
      },
    })
    expect(() => read('unknown')).toThrow(RangeError)
    expect(reads).toBe(0)
    expect(read('it').title).toBe('Pagina')
    expect(reads).toBe(1)
  })

  it('shares concurrent imports per language and allows a retry after failure', async () => {
    let attempts = 0
    const load = createCatalogLoader({
      it: async () => {
        attempts += 1

        if (attempts === 1) {
          throw new Error('offline')
        }

        return { title: 'Pagina' }
      },
      en: async () => ({ title: 'Page' }),
    })
    const requests = await Promise.allSettled([load('it'), load('it'), load('en')])
    expect(requests.map(({ status }) => status)).toEqual(['rejected', 'rejected', 'fulfilled'])
    await expect(load('it')).resolves.toEqual({ translation: { title: 'Pagina' } })
    expect(attempts).toBe(2)
  })

  it('loads only the requested resource and rejects inherited loaders', async () => {
    const calls: string[] = []
    const load = createCatalogLoader<string, { title: string }>({
      it: async () => {
        calls.push('it')

        return { title: 'Pagina' }
      },
      en: async () => {
        calls.push('en')

        return { title: 'Page' }
      },
    })
    expect(calls).toEqual([])
    await expect(load('constructor')).rejects.toThrow(RangeError)
    await expect(load('en')).resolves.toEqual({ translation: { title: 'Page' } })
    expect(calls).toEqual(['en'])
  })
})

it('rejects empty catalogs and keeps language-specific resources between lookups', () => {
  expect(() => createCatalog({})).toThrow('A translation catalog needs at least one language')
  const read = serverCatalog({ en: { title: 'Page' }, it: { title: 'Pagina' } })
  expect(read('it')('title')).toBe('Pagina')
  expect(read('en')('title')).toBe('Page')
  expect(read('it')('title')).toBe('Pagina')
})

it('creates an isolated synchronous engine and caches the fixed translator, never the active language', () => {
  const instance = createInstance()
  const engine = initializeCatalog('en', ['en', 'it'], { instance })
  expect(engine).toBe(instance)
  expect(engine.isInitialized).toBe(true)
  expect(engine.language).toBe('en')
  expect(engine.hasResourceBundle('it', 'translation')).toBe(false)
  engine.addResourceBundle('it', 'translation', { fallback: 'Pagina' })
  expect(engine.t('fallback')).toBe('fallback')
  expect(engine.language).toBe('en')
  const readIt = vi.fn(() => ({ title: 'Pagina' }))
  const readEn = vi.fn(() => ({ title: 'Page' }))
  const read = serverCatalog({
    get it() {
      return readIt()
    },
    get en() {
      return readEn()
    },
  })
  const english = read('en')
  expect(readIt).not.toHaveBeenCalled()
  expect(read('it')('title')).toBe('Pagina')
  expect(read('en')).toBe(english)
  expect(english('title')).toBe('Page')
  expect(readIt).toHaveBeenCalledOnce()
  expect(readEn).toHaveBeenCalledOnce()
})

it('shares completed imports and retries after a synchronous loader error without discarding other languages', async () => {
  const it = vi.fn(async () => ({ title: 'Pagina' }))
  const en = vi
    .fn<() => Promise<{ title: string }>>()
    .mockImplementationOnce(() => {
      throw new Error('unavailable')
    })
    .mockResolvedValue({ title: 'Page' })
  const load = createCatalogLoader({ it, en })
  const first = load('it')
  const failed = load('en')
  expect(load('it')).toBe(first)
  expect(load('en')).toBe(failed)
  await expect(failed).rejects.toThrow('unavailable')
  const saved = await first
  expect(await load('it')).toBe(saved)
  const retried = await load('en')
  expect(retried.translation.title).toBe('Page')
  expect(await load('en')).toBe(retried)
  expect(it).toHaveBeenCalledOnce()
  expect(en).toHaveBeenCalledTimes(2)
})

it('deduplicates installation, reuses the loaded source after eviction and never switches during preload', async () => {
  const engine = initializeCatalog('it', ['it', 'en'])
  const it = vi.fn(async () => ({ title: 'Pagina' }))
  const en = vi.fn(async () => ({ title: 'Page' }))
  const load = createCatalogLoader({ it, en })
  const ensure = createCatalogInstaller(engine, load)
  const added = vi.fn()
  engine.store.on('added', added)
  const first = ensure('en')
  expect(ensure('en')).toBe(first)
  await first
  await ensure('en')
  expect(added).toHaveBeenCalledOnce()
  expect(engine.getFixedT('en')('title')).toBe('Page')
  expect(engine.language).toBe('it')
  expect(it).not.toHaveBeenCalled()
  engine.removeResourceBundle('en', 'translation')
  await ensure('en')
  expect(added).toHaveBeenCalledTimes(2)
  expect(en).toHaveBeenCalledOnce()
  const other = initializeCatalog('it', ['it', 'en'])
  await createCatalogInstaller(other, load)('en')
  expect(other.getFixedT('en')('title')).toBe('Page')
  expect(en).toHaveBeenCalledOnce()
})

it('releases a failed installation and respects a bundle supplied while an import was pending', async () => {
  const engine = initializeCatalog('it', ['it', 'en'])
  const en = vi
    .fn<() => Promise<{ title: string }>>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ title: 'Imported' })
  const ensure = createCatalogInstaller(engine, createCatalogLoader({ en }))
  await expect(ensure('en')).rejects.toThrow('offline')
  expect(engine.hasResourceBundle('en', 'translation')).toBe(false)
  const retry = ensure('en')
  engine.addResourceBundle('en', 'translation', { title: 'Already supplied' })
  await retry
  expect(en).toHaveBeenCalledTimes(2)
  expect(engine.getFixedT('en')('title')).toBe('Already supplied')
})

it('retries a failed synchronous catalog lookup and leaves the source untouched', () => {
  const source = { heading: 'Page', list: ['First'] }
  let attempts = 0
  const get = createCatalog({
    get en() {
      if (++attempts === 1) {
        throw new Error('not ready')
      }

      return source
    },
  })
  expect(() => get('en')).toThrow('not ready')
  const result = get('en')
  expect(result).toEqual(source)
  expect(result.list).not.toBe(source.list)
  expect(get('en')).toBe(result)
  expect(attempts).toBe(2)
})

it('constructs the static registry on first use and retries setup without resolving the other language', () => {
  const italian = vi.fn(() => ({ title: 'Pagina' }))
  const registry = vi.fn(() => ({
    get it() {
      return italian()
    },
    en: { title: 'Page' },
  }))
  registry.mockImplementationOnce(() => {
    throw new Error('not ready')
  })
  const read = createCatalog<'it' | 'en', { title: string }>(registry)
  expect(registry).not.toHaveBeenCalled()
  expect(() => read('en')).toThrow('not ready')
  const page = read('en')
  expect(page.title).toBe('Page')
  expect(italian).not.toHaveBeenCalled()
  expect(read('it').title).toBe('Pagina')
  expect(read('en')).toBe(page)
  expect(registry).toHaveBeenCalledTimes(2)
  expect(italian).toHaveBeenCalledOnce()
})

it('reuses the Astro single-language translator across fresh wrappers only for the same source and language', () => {
  const it = { title: 'Pagina' }
  const first = serverCatalog({ it })('it')
  const other = serverCatalog({ it: { title: 'Altro' } })('it')
  expect(other).not.toBe(first)
  expect(other('title')).toBe('Altro')
  expect(serverCatalog({ en: it })('en')).not.toBe(first)
  expect(serverCatalog({ it })('it')).toBe(first)
  expect(first('title')).toBe('Pagina')
  const mixed = serverCatalog({ it, en: { title: 'Page' } })
  expect(mixed('it')).not.toBe(first)
  expect(mixed('en')('title')).toBe('Page')
})

it('keeps literal dotted keys distinct from nested copy in static and deferred dictionaries', async () => {
  const source = { 'menu.close': 'Literal', menu: { close: 'Nested' } }
  const read = createCatalog({ en: source })
  const page = createDeferredCatalog({ en: async () => source })

  for (const copy of [read('en'), await page.load('en')]) {
    expect(copy).toEqual(source)
    expect(copy.menu).not.toBe(source.menu)
  }

  expect(page.read('en')).not.toBe(read('en'))
})

it('interpolates literal and nested keys independently across language loads', async () => {
  const en = { 'menu.close': 'Close {name}', menu: { close: 'Hide {name}' } }
  const it = { 'menu.close': 'Chiudi {name}', menu: { close: 'Nascondi {name}' } }
  const defaults = { name: 'A & B' }
  const read = createCatalog({ en, it }, defaults)
  const page = createDeferredCatalog({ en: async () => en, it: async () => it }, defaults)
  await Promise.all([page.load('en'), page.load('it')])

  for (const lookup of [read, page.read]) {
    expect(lookup('en')).toEqual({ 'menu.close': 'Close A & B', menu: { close: 'Hide A & B' } })
    expect(lookup('it')).toEqual({ 'menu.close': 'Chiudi A & B', menu: { close: 'Nascondi A & B' } })
  }
})

it('keeps missing keys local to the requested language', () => {
  const engine = initializeCatalog('it', ['it', 'en'])
  engine.addResourceBundle('en', 'translation', { missing: { key: 'English' } })
  expect(engine.t('missing.key')).toBe('missing.key')
  expect(engine.t('another.key', { defaultValue: 'Pagina' })).toBe('Pagina')
  expect(engine.options.fallbackLng).toBe(false)
})

it('prepares only selected island resources and isolates standalone renders', async () => {
  const en = vi.fn(async () => ({ title: 'Page' }))
  const loaders = { it: async () => ({ title: 'Pagina' }), en }
  const island = await prepareCatalog(loaders, ['it', 'it'])
  expect(island.read('it').title).toBe('Pagina')
  expect(() => island.read('en')).toThrow(RangeError)
  expect(en).not.toHaveBeenCalled()

  const server = await prepareCatalog(loaders)
  expect(server.read('en').title).toBe('Page')
  expect(await server.load('it')).toBe(server.read('it'))
  expect(server.read('it')).not.toBe(island.read('it'))
  expect(() => island.read('en')).toThrow(RangeError)
  expect(await island.load('en')).toBe(island.read('en'))
  expect(en).toHaveBeenCalledTimes(2)
})

it('exposes imported translations synchronously only after a successful load', async () => {
  const load = createCatalogLoader({ it: async () => ({ title: 'Pagina' }) })
  expect(() => load.read('it')).toThrow(RangeError)
  const bundle = await load('it')
  expect(load.read('it')).toBe(bundle.translation)
})

it('returns the same fixed copy from the public asynchronous and synchronous APIs', async () => {
  const { getTranslations, loadLanguage } = await import('../src/i18n')
  const italian = await loadLanguage('it')
  const english = await loadLanguage('en')
  expect(getTranslations('it')).toBe(italian)
  expect(getTranslations('en')).toBe(english)
  expect(italian).not.toBe(english)
})

it('shares pending reads, releases failures and preserves successful language requests', async () => {
  const title = vi.fn((language: string) => language.toUpperCase())
  title.mockImplementationOnce(() => {
    throw new Error('unavailable')
  })

  const load = createLanguageLoader(title)
  const failed = load('it')
  expect(load('it')).toBe(failed)
  await expect(failed).rejects.toThrow('unavailable')
  const english = load('en')
  await expect(english).resolves.toBe('EN')
  await expect(load('it')).resolves.toBe('IT')
  expect(load('en')).toBe(english)
  expect(title).toHaveBeenCalledTimes(3)
})

it('expands the same defaults in deferred and server catalogs without sharing render state', async () => {
  const en = vi.fn(async () => ({ translation: { title: 'Hello {name}' } }))
  const loaders = { it: async () => ({ translation: { title: 'Ciao {name}' } }), en }
  const client = await prepareCatalog(loaders, ['it'], { name: 'Ada' })
  expect(client.read('it').translation.title).toBe('Ciao Ada')
  expect(en).not.toHaveBeenCalled()
  const server = await prepareCatalog(loaders, undefined, { name: 'Lin' })
  expect(server.read('en').translation.title).toBe('Hello Lin')
  expect(() => client.read('en')).toThrow(RangeError)
  expect((await client.load('en')).translation.title).toBe('Hello Ada')
  expect(server.read('it').translation.title).toBe('Ciao Lin')
})

it('shares one lazy load and isolates copied and interpolated catalogs', async () => {
  const translation = { title: 'Hello {name}' }
  const en = vi.fn(async () => ({ translation }))
  const loaders = { it: async () => ({ translation: { title: 'Ciao' } }), en }
  const client = bindTranslations(await prepareCatalog(loaders, []))
  expect(en).not.toHaveBeenCalled()
  expect(() => client.getTranslations('en')).toThrow(RangeError)
  const copy = client.loadLanguage('en')
  const bundle = client.loadLanguageResources('en')
  for (const resource of [await copy, (await bundle).translation, client.getTranslations('en')]) {
    expect(resource).toStrictEqual(translation)
    expect(resource).not.toBe(translation)
  }
  expect(en).toHaveBeenCalledOnce()

  const server = bindTranslations(await prepareCatalog(loaders, undefined))
  expect(server.getTranslations('en')).not.toBe(translation)
  const isolated = bindTranslations(await prepareCatalog(loaders))
  expect(isolated.getTranslations('en')).not.toBe(translation)
  const expanded = bindTranslations(await prepareCatalog(loaders, ['en'], { name: 'Ada' }))
  expect(expanded.getTranslations('en').title).toBe('Hello Ada')
  expect(translation.title).toBe('Hello {name}')
})

it('rejects unsupported initial and fallback languages before touching the supplied instance', () => {
  const instance = createInstance()
  const init = vi.spyOn(instance, 'init')
  expect(() => initializeCatalog('en-US', ['it', 'en'], { instance })).toThrow(RangeError)
  expect(() => initializeCatalog('en', ['it'], { instance })).toThrow(RangeError)
  expect(init).not.toHaveBeenCalled()
})

it('validates the entire initial selection before starting any imports', async () => {
  const it = vi.fn(async () => ({ title: 'Pagina' }))
  const loaders: Record<string, typeof it> = { it }
  await expect(prepareCatalog(loaders, ['it', 'constructor'])).rejects.toThrow(RangeError)
  expect(it).not.toHaveBeenCalled()
})

it('separates server preparation, deferred app bootstrap and Astro document selection', () => {
  const page = { documentElement: { lang: 'it-CH' }, querySelector: () => null }
  const pick = vi.fn(() => ['it'])
  expect(initialLanguages(pick, null)).toBeUndefined()
  expect(initialLanguages(pick, page)).toEqual(['it'])
  expect(pick).toHaveBeenCalledWith('it-CH')
})

it('installs the prepared catalog on a chosen engine without switching its active language', async () => {
  const engine = initializeCatalog('it', ['it', 'en'])
  const en = vi.fn(async () => ({ translation: { title: 'Page' } }))
  const catalog = bindTranslations(await prepareCatalog({ en }, []))
  const ensure = catalog.installOn(engine)
  await Promise.all([ensure('en'), catalog.loadLanguage('en')])
  expect(en).toHaveBeenCalledOnce()
  expect(engine.language).toBe('it')
  expect(engine.getResourceBundle('en', 'translation')).toEqual(catalog.getTranslations('en'))
  const tree = catalog.createTranslationTree('en', ['en'])
  expect(tree.instance).not.toBe(engine)
  expect(tree.instance.language).toBe('en')
  expect(tree.instance.getResourceBundle('en', 'translation')).toEqual(catalog.getTranslations('en'))
})
