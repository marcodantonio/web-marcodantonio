import { expect, test } from 'vitest'
import { inputLimit } from '../worker/lib/input-limit'

test('checks declared and streamed sizes independently, accepting exactly the byte limit', () => {
  expect(inputLimit(4, '5').oversized).toBe(true)

  for (const header of [undefined, null, 'invalid', '1', '4']) {
    const limit = inputLimit(4, header)
    expect(limit.oversized).toBe(false)
    expect(limit.accept(new Uint8Array(1))).toBe(true)
    expect(limit.accept(new Uint8Array(3))).toBe(true)
    expect(limit.accept(new Uint8Array(1))).toBe(false)
  }
})

test('counts only the bytes in each view and keeps a rejected stream over budget', () => {
  const bytes = new TextEncoder().encode('a€b')
  const limit = inputLimit(3, 3)

  expect(limit.oversized).toBe(false)
  expect(limit.accept(bytes.subarray(1, 4))).toBe(true)
  expect(limit.accept(bytes.subarray(4))).toBe(false)
  expect(limit.accept(bytes.subarray(0, 0))).toBe(false)
  expect(inputLimit(3, 4).oversized).toBe(true)
})
