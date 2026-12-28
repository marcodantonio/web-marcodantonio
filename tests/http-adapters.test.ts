import { expect, test } from 'vitest'
import { compactError, envelopeError, flatError } from '../worker/lib/http-adapters'

test('keeps transport status outside each public error shape', () => {
  expect(compactError(429, 'limit')).toStrictEqual({
    status: 429,
    body: { error: 'limit', code: 'limit', message: 'Too many requests.' },
  })
  expect(envelopeError(400, 'bad', 'Invalid', null)).toStrictEqual({
    status: 400,
    body: {
      code: 'bad',
      message: 'Invalid',
      success: false,
      error: { code: 'bad', message: 'Invalid', details: null },
    },
  })
  expect(flatError(403, 'denied', 'Denied', 'req', {})).toStrictEqual({
    status: 403,
    body: { error: 'Denied', message: 'Denied', code: 'denied', requestId: 'req' },
  })
  expect(flatError(422, 'invalid', 'Invalid', undefined, { field: 'name' }).body.details).toEqual({ field: 'name' })
})

test('uses a public fallback for an unmapped status without changing the legacy code', () => {
  expect(compactError(418, 'custom')).toStrictEqual({
    status: 418,
    body: { code: 'custom', message: 'Request failed.', error: 'custom' },
  })
})
