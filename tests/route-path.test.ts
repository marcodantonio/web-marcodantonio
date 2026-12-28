import { describe, expect, it } from 'vitest'

import { captures, matches, routeMethod, routeSegments } from '../worker/lib/route-path'

describe('Worker route paths', () => {
  it('keeps strict path boundaries unless the router explicitly collapses separators', () => {
    expect(routeSegments('/')).toEqual([''])
    expect(routeSegments('/api//a%2Fb/')).toEqual(['api', '', 'a%2Fb', ''])
    expect(routeSegments('//api//a%2Fb/', 'collapse')).toEqual(['api', 'a%2Fb'])
    expect(routeSegments('/', 'collapse')).toEqual([])
    expect(routeSegments('api/:id', 'collapse')).toEqual(['api', ':id'])
  })

  it('distinguishes a mounted wildcard from a slash-delimited subtree', () => {
    const pattern = ['api', '*']
    expect(matches(pattern, routeSegments('/api'))).toBe(true)
    expect(matches(pattern, routeSegments('/api'), 'descendants')).toBe(false)
    expect(matches(pattern, routeSegments('/api/'), 'descendants')).toBe(true)
    expect(matches(pattern, routeSegments('/api//account'), 'descendants')).toBe(true)

    for (const other of ['/apiary/account', '/api%2Faccount', '//api/account', '/%61pi/account']) {
      expect(matches(pattern, routeSegments(other), 'descendants')).toBe(false)
    }
  })

  it('prefers explicit HEAD handlers and only checks for them on HEAD requests', () => {
    expect(routeMethod('HEAD', () => true)).toBe('HEAD')
    expect(routeMethod('HEAD', () => false)).toBe('GET')
    const unexpected = () => {
      throw new Error('Unnecessary route lookup')
    }

    expect(routeMethod('GET', unexpected)).toBe('GET')
    expect(routeMethod('DELETE', unexpected)).toBe('DELETE')
    expect(routeMethod('head', unexpected)).toBe('head')
  })

  it('matches literal segments without collapsing empty segments', () => {
    expect(matches([], [])).toBe(true)
    expect(matches([''], [''])).toBe(true)
    expect(matches(['api'], ['api', ''])).toBe(false)
    expect(matches(['api', 'user'], ['api'])).toBe(false)
    expect(matches(['api', 'user'], ['api', 'users'])).toBe(false)
    expect(matches(['api', ':id'], ['api', ''])).toBe(false)
    expect(matches(['api', ':id'], ['api', 'a%2Fb'])).toBe(true)
  })
  it('supports a trailing wildcard without crossing the literal prefix', () => {
    expect(matches(['*'], [])).toBe(true)
    expect(matches(['v1', '*'], ['v1'])).toBe(true)
    expect(matches(['v1', '*'], ['v1', 'users', 'one'])).toBe(true)
    expect(matches(['v1', '*'], [])).toBe(false)
    expect(matches(['v1', '*'], ['v10'])).toBe(false)
    expect(matches(['*', 'file'], ['image', 'file'])).toBe(true)
    expect(matches(['*', 'file'], ['', 'file'])).toBe(false)
  })
  it('decodes named parameters exactly once and only after a structural match', () => {
    expect(matches([':name', 'edit'], ['%E0%A4', 'view'])).toBe(false)
    expect(() => captures([':name'], ['%E0%A4'])).toThrow(URIError)
    expect(captures([':id', ':slug', ':__proto__', '*'], ['a%2Fb', '%252F', '%C3%A9', 'rest'])).toEqual(
      new Map([
        ['id', 'a/b'],
        ['slug', '%2F'],
        ['__proto__', 'é'],
      ])
    )
  })
})
