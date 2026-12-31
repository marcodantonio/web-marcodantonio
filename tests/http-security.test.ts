import { expect, test } from 'vitest'
import { applyHttpSecurity } from '../worker/lib/http-security'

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
