import { expect, test } from 'vitest'
import { isAllowedOrigin, requestOrigin } from '../worker/lib/csrf-origin'

const site = 'https://account.example.test:8443'

test('mutations requiring an explicit Origin never inherit the referring page', () => {
  const headers = new Headers({ referer: site + '/settings' })
  expect(requestOrigin(headers, 'origin-only')).toBeNull()
  expect(requestOrigin(headers)).toBe(site)
  headers.set('origin', site)
  expect(isAllowedOrigin(requestOrigin(headers, 'origin-only'), [site])).toBe(true)
  headers.append('origin', site)
  expect(isAllowedOrigin(requestOrigin(headers), [site])).toBe(false)
})

test('malformed or ambiguous referrers cannot be repaired into trusted origins', () => {
  for (const referer of [
    'https:account.example.test:8443',
    'https://account.example.test:99999/page',
    'https:///account.example.test:8443',
    'https://@account.example.test:8443/',
    site + '/page, https://other.example.test',
    site + '\\other',
  ]) {
    expect(requestOrigin(new Headers({ referer }))).toBeNull()
  }
})

test('an explicit opaque origin is never replaced by a trusted Referer', () => {
  for (const origin of ['null', '', site + '/', 'http://account.example.test:8443', site + '.other']) {
    const headers = new Headers({ origin, referer: site + '/account' })
    expect(isAllowedOrigin(requestOrigin(headers), [site])).toBe(false)
  }
})
