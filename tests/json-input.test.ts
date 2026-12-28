import { expect, test } from 'vitest'
import { decodeJson, parseJsonInput } from '../worker/lib/json-input'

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

test('distinguishes a blank optional document from a JSON string or invalid padding', () => {
  expect(decodeJson(encode('\u00a0\t'), true)).toStrictEqual({})
  expect(decodeJson(encode('"  "'), true)).toBe('  ')
  expect(decodeJson(encode('false'), true)).toBe(false)
  expect(() => decodeJson(encode('\u00a0{}'), true)).toThrow(SyntaxError)
  expect(() => decodeJson(new Uint8Array([255]), true)).toThrow()
})

test('passes decoded values to the schema and returns its transformed result', () => {
  const schema = { parse: (value: unknown) => Array.isArray(value) && value.length }

  expect(parseJsonInput(encode('[1,2]'), schema)).toBe(2)
  expect(parseJsonInput(encode(' '), schema, { allowEmpty: true })).toBe(false)
  expect(() => parseJsonInput(encode(' '), schema)).toThrow(SyntaxError)
})

test('keeps decoding failures separate from validation errors', () => {
  const malformed = new Error('invalid JSON')
  const invalid = new TypeError('invalid shape')
  const options = { invalidJson: () => malformed }
  const schema = {
    parse() {
      throw invalid
    },
  }

  expect(() => parseJsonInput(new Uint8Array([255]), schema, options)).toThrow(malformed)
  expect(() => parseJsonInput(encode('{'), schema, options)).toThrow(malformed)
  expect(() => parseJsonInput(encode('null'), schema, options)).toThrow(invalid)
})
