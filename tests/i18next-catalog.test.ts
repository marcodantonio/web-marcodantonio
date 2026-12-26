import { describe, expect, it } from 'vitest'
import { createCatalog } from '../src/i18n/catalog'

describe('i18next catalogs', () => {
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
})
