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
  applyHttpSecurity(headers, { secure: true, privateReferrer: true })
  expect(headers.get('Referrer-Policy')).toBe('no-referrer')
  expect(headers.get('Content-Security-Policy')).toBe("default-src 'self'")
  expect(headers.get('Set-Cookie')).toBe('example=1')
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Strict-Transport-Security')).toBe('max-age=63072000; includeSubDomains; preload')
})

test('each answer has one request ID, and a site can set its own before', () => {
  const first = new Headers()
  const second = new Headers()
  applyHttpSecurity(first, { secure: true })
  applyHttpSecurity(second, { secure: true })
  const id = first.get('X-Request-Id')
  expect(id).toMatch(/^[\da-f-]{36}$/u)
  expect(second.get('X-Request-Id')).not.toBe(id)
  applyHttpSecurity(first, { secure: true })
  expect(first.get('X-Request-Id')).toBe(id)
})

test('empty CSP falls back to denial without weakening an existing private referrer policy', () => {
  const headers = new Headers({ 'Content-Security-Policy': '', 'Referrer-Policy': 'no-referrer' })
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Content-Security-Policy')).toContain("default-src 'none'")
  expect(headers.get('Referrer-Policy')).toBe('no-referrer')
})

test('issuing cookies excludes public and edge storage while anonymous assets retain their lifetime', () => {
  const headers = new Headers({ 'Cache-Control': 'public, max-age=600', 'CDN-Cache-Control': 'max-age=900' })
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Cache-Control')).toBe('public, max-age=600')
  expect(headers.get('CDN-Cache-Control')).toBe('max-age=900')

  headers.append('Set-Cookie', 'session=a; HttpOnly')
  headers.append('Set-Cookie', 'csrf=b; Secure')
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Cache-Control')).toBe('no-store')
  expect(headers.has('CDN-Cache-Control')).toBe(false)
  expect(headers.getSetCookie()).toEqual(['session=a; HttpOnly', 'csrf=b; Secure'])
})

test('Worker replies without an application CSP deny active content and embedding', () => {
  const headers = new Headers()
  applyHttpSecurity(headers, { secure: true })
  expect(headers.get('Content-Security-Policy')).toBe(
    "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
  )
})
