import { describe, expect, expectTypeOf, it } from 'vitest'
import { createCatalog, createCatalogLoader, serverCatalog } from '../src/i18n/catalog'

describe('i18next catalogs', () => {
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
