import { expect, test } from 'vitest'
import { decodeJson } from '../worker/lib/json-input'

const encode = (text: string) => new TextEncoder().encode(text)

test('decodes UTF-8 JSON and leaves shape validation to the caller', () => {
  expect(decodeJson(encode('{"currency":"€"}'))).toStrictEqual({ currency: '€' })
  expect(decodeJson(encode('[null]'))).toStrictEqual([null])
  expect(decodeJson(encode('null'), true)).toBeNull()
})

test('only accepts a blank document when explicitly optional', () => {
  expect(decodeJson(encode(' \n'), true)).toStrictEqual({})
  expect(() => decodeJson(encode(' '))).toThrow()
  expect(() => decodeJson(encode('{'), true)).toThrow()
  expect(() => decodeJson(new Uint8Array([34, 255, 34]))).toThrow()
})
