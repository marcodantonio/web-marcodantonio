import { expect, test } from 'vitest'
import { compactError, envelopeError, flatError } from '../worker/lib/http-adapters'

test('keeps transport status outside each public error shape', () => {
  expect(compactError(429, 'limit')).toStrictEqual({ status: 429, body: { error: 'limit' } })
  expect(envelopeError(400, 'bad', 'Invalid', null)).toStrictEqual({
    status: 400,
    body: { success: false, error: { code: 'bad', message: 'Invalid', details: null } },
  })
  expect(flatError(403, 'denied', 'Denied', 'req', {})).toStrictEqual({
    status: 403,
    body: { error: 'Denied', code: 'denied', requestId: 'req' },
  })
  expect(flatError(422, 'invalid', 'Invalid', undefined, { field: 'name' }).body.details).toEqual({ field: 'name' })
})
