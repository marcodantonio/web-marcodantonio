import { expect, it, vi } from 'vitest'
import { localDestination, writeHistory } from '../../src/lib/browser-navigation'

it('resolves local addresses and keeps encoded separators, searches and anchors', () => {
  const base = location.origin + '/collection/a%2Fb?tab=current'
  expect(localDestination('#details', base).href).toBe(base + '#details')
  expect(localDestination('?lang=en', base).href).toBe(location.origin + '/collection/a%2Fb?lang=en')
  expect(localDestination('../overview', base).pathname).toBe('/overview')
  expect(localDestination(new URL(base), base).href).toBe(base)
})

it('preserves entry state during a fragment update and explicitly clears it on a new entry', () => {
  const old = { state: history.state, href: location.href }
  const state = { key: 'initial', values: [1, 2] }
  const spy = vi.spyOn(history, 'pushState').mockImplementation(() => undefined)

  try {
    history.replaceState(state, '', '/current?tab=one')
    writeHistory('#section', 'replace')
    expect(location.pathname + location.search + location.hash).toBe('/current?tab=one#section')
    expect(history.state).toEqual(state)
    writeHistory('/next', 'push')
    expect(spy).toHaveBeenCalledWith(null, '', new URL('/next', location.href))
    writeHistory('/next', 'replace', null)
    expect(history.state).toBeNull()
  } finally {
    spy.mockRestore()
    history.replaceState(old.state, '', old.href)
  }
})

it('does not send an external or ambiguous URL to browser history', () => {
  const original = location.href

  for (const address of [
    '//example.invalid/path',
    'data:text/plain,abc',
    'https://other.invalid/',
    'https://me@other.invalid/',
  ]) {
    expect(() => writeHistory(address, 'replace')).toThrow('same-origin')
  }

  const withUser = new URL(location.href)
  withUser.username = 'me'
  expect(() => writeHistory(withUser, 'replace')).toThrow('same-origin')
  expect(location.href).toBe(original)
})
