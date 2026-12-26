import { expect, test } from 'vitest'
import { apiError } from '../worker/lib/api-error'

test('keeps transport status separate and omits absent details', () => {
  expect(apiError(403, { code: 'denied' })).toStrictEqual({ status: 403, error: { code: 'denied' } })
})

test('preserves localized messages and explicit details, including null', () => {
  const error = { code: 'invalid', message: 'Dato non valido' }
  const details = { field: 'name' }

  expect(apiError(422, error).error).toStrictEqual(error)
  expect(apiError(422, error, details).error).toStrictEqual({ ...error, details })
  expect(apiError(422, error, null).error).toStrictEqual({ ...error, details: null })
})
