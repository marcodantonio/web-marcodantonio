import { expect, test } from 'vitest'
import { isSameOrigin, isTrustedOrigin } from '../worker/lib/request-origin'

test('a matching host cannot authorize a different scheme or a URL with credentials', () => {
  const host = 'marcodantonio.it'
  expect(isSameOrigin(new Headers({ host, origin: 'http://' + host }))).toBe(false)
  const headers = new Headers({ host, origin: 'https://' + host })
  expect(isSameOrigin(headers, 'https://other.test/api')).toBe(false)
  expect(isSameOrigin(headers, 'https://' + host + ':8443/api')).toBe(false)
  expect(isSameOrigin(headers, 'https://' + host + '/api')).toBe(true)
  expect(isTrustedOrigin('https://user@' + host)).toBe(false)
  expect(isTrustedOrigin('https://' + host + '/path')).toBe(false)
})
