import { expect, test } from 'vitest'
import { applyHttpSecurity, isAllowedOrigin, requestOrigin } from '../worker/lib/http-security'

const site = 'https://site.test'

test('only an absent Origin permits a referring page as evidence', () => {
  const headers = new Headers({ referer: site + '/page?q=1' })
  expect(requestOrigin(headers)).toBe(site)

  for (const origin of ['null', '', 'https://other.test']) {
    headers.set('origin', origin)
    expect(isAllowedOrigin(requestOrigin(headers), [site])).toBe(false)
  }

  expect(requestOrigin(new Headers())).toBeNull()

  for (const referer of [
    'invalid',
    'blob:https://site.test/id',
    'https://user@site.test/',
    'https://:pass@site.test/',
  ]) {
    expect(requestOrigin(new Headers({ referer }))).toBeNull()
  }
})

test('only exact serialized HTTP origins match the configured list', () => {
  expect(isAllowedOrigin(site, [site])).toBe(true)
  expect(isAllowedOrigin('http://localhost:5173', [site, 'http://localhost:5173'])).toBe(true)
  expect(isAllowedOrigin(null, [site])).toBe(false)

  for (const origin of ['http://site.test', site + ':9000', site + '.other.test']) {
    expect(isAllowedOrigin(origin, [site])).toBe(false)
  }

  for (const origin of ['', 'null', 'ftp://site.test', site + '/', site + ', ' + site, 'https://user@site.test']) {
    expect(isAllowedOrigin(origin, [origin])).toBe(false)
  }
})

test('security headers preserve application policy, cookies and response metadata', () => {
  const headers = new Headers({
    'Content-Security-Policy': "default-src 'self'",
    'Set-Cookie': 'example=1',
    'X-Frame-Options': 'ALLOW',
  })
  applyHttpSecurity(headers, { secure: false })
  expect(headers.get('X-Content-Type-Options')).toBe('nosniff')
  expect(headers.get('X-Frame-Options')).toBe('DENY')
  expect(headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin')
  expect(headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin')
  expect(headers.get('Permissions-Policy')).toContain('camera=()')
  expect(headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
  expect(headers.has('Strict-Transport-Security')).toBe(false)
  applyHttpSecurity(headers, { secure: true, hsts: 'max-age=63072000', permissions: 'usb=()', privateReferrer: true })
  expect(headers.get('Strict-Transport-Security')).toBe('max-age=63072000')
  expect(headers.get('Permissions-Policy')).toBe('usb=()')
  expect(headers.get('Referrer-Policy')).toBe('no-referrer')
  expect(headers.get('Content-Security-Policy')).toBe("default-src 'self'")
  expect(headers.get('Set-Cookie')).toBe('example=1')
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains; preload')
})

test('Worker replies without an application CSP deny active content and embedding', () => {
  const headers = new Headers()
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Content-Security-Policy')).toBe(
    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
  )
})
