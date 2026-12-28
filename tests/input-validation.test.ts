import { expect, test } from 'vitest'
import { isInputChoice, isInputList, isInputNumber, isInputString } from '../src/lib/input-validation'
import { isInputObject, parseInputText } from '../worker/lib/input-validation'

test('accepts JSON objects without dropping unknown or nested fields', () => {
  const value = { nested: [null, { enabled: false }] }
  expect(isInputObject(value)).toBe(true)
  expect(isInputObject({})).toBe(true)

  for (const invalid of [null, undefined, [], [value], 'text', 1, false]) {
    expect(isInputObject(invalid)).toBe(false)
  }
})

test('narrows exact string choices without normalizing untrusted values', () => {
  const theme = (value: unknown): 'dark' | 'light' | undefined =>
    isInputChoice(value, ['light', 'dark']) ? value : undefined

  expect(theme('light')).toBe('light')
  expect(theme('dark')).toBe('dark')
  expect(isInputChoice('dark', [])).toBe(false)

  for (const invalid of ['Dark', 'dark ', 'toString', ['light'], null, 0, false]) {
    expect(theme(invalid)).toBeUndefined()
  }
})

test('rejects blank and non-string fields without coercion', () => {
  for (const invalid of [undefined, null, false, 1, {}, ['text'], '', ' \n\t']) {
    expect(parseInputText(invalid)).toBeUndefined()
    expect(parseInputText(invalid, { preserveWhitespace: true })).toBeUndefined()
  }
})

test('limits the returned text in UTF-16 code units without truncating it', () => {
  const padded = '  🎵  '
  expect(parseInputText(padded, { maxLength: 2 })).toBe('🎵')
  expect(parseInputText(padded, { maxLength: 1 })).toBeUndefined()
  expect(parseInputText(padded, { preserveWhitespace: true, maxLength: 6 })).toBe(padded)
  expect(parseInputText(padded, { preserveWhitespace: true, maxLength: 5 })).toBeUndefined()
  expect(parseInputText('a', { maxLength: 0 })).toBeUndefined()
})

test('bounds raw labels and finite numbers without trimming, rounding or coercing', () => {
  expect(isInputString('  ', 2)).toBe(true)
  expect(isInputString(' 🎵', 2)).toBe(false)
  expect(isInputString(['a'], 2)).toBe(false)
  expect(isInputNumber(0, 0, 2)).toBe(true)
  expect(isInputNumber(1.5, 0, 2)).toBe(true)
  expect(isInputNumber(2, 0, 2)).toBe(true)

  for (const value of [-1, 2.01, NaN, Infinity, -Infinity, '1', null, false]) {
    expect(isInputNumber(value, 0, 2)).toBe(false)
  }
})

test('rejects the whole list for missing or invalid elements and enforces both bounds', () => {
  const valid = (value: unknown) => isInputList(value, 2, (item) => isInputNumber(item, 0, 1))
  expect(valid([0])).toBe(true)
  expect(valid([0, 1])).toBe(true)

  for (const value of [null, {}, [], Array(1), [1, '0'], [0, 0, 0]]) {
    expect(valid(value)).toBe(false)
  }
})
