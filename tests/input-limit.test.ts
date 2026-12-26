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
