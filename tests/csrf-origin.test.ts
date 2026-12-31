import { expect, test } from 'vitest'
import { isAllowedOrigin, isOtherSite, matchesOrigin } from '../worker/lib/csrf-origin'

const url = new URL('https://account.example.test:8443/api/account')
const ask = (headers: Record<string, string>) => new Request(url, { method: 'POST', headers })

test('only the exact origin of the address proves the same site', () => {
  expect(matchesOrigin(ask({ Origin: url.origin }), url)).toBe(true)
  expect(isOtherSite(ask({ Origin: url.origin }), url)).toBe(false)

  for (const origin of [
    'null',
    '',
    url.origin + '/',
    url.origin + '.other',
    'http://account.example.test:8443',
    'https://user@account.example.test:8443',
    `${url.origin}, ${url.origin}`,
  ]) {
    const request = ask({ Origin: origin, Referer: url.origin + '/account' })
    expect(matchesOrigin(request, url)).toBe(false)
    expect(isOtherSite(request, url)).toBe(true)
  }
})

test('the referring page is no evidence, and a client without an origin is not another site', () => {
  const request = ask({ Referer: url.origin + '/account' })
  expect(matchesOrigin(request, url)).toBe(false)
  expect(isOtherSite(request, url)).toBe(false)
})

test('a list matches only a complete serialized origin', () => {
  const local = 'http://localhost:5173'
  expect(isAllowedOrigin(local, [url.origin, local])).toBe(true)
  expect(isAllowedOrigin(null, [url.origin])).toBe(false)

  for (const entry of ['https:account.example.test', 'null', url.origin + '/']) {
    expect(isAllowedOrigin(entry, [entry])).toBe(false)
  }
})
