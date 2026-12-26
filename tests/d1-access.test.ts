import { expect, it, vi } from 'vitest'
import { bindD1 } from '../worker/lib/d1-access'

it('passes the original statement and ordered values separately to D1', () => {
  const query = {}
  const bind = vi.fn(() => query)
  const prepare = vi.fn(() => ({ bind }))
  const params = Object.freeze(["a'b", 0, null])

  expect(bindD1({ prepare }, 'statement', params)).toBe(query)
  expect(prepare).toHaveBeenCalledExactlyOnceWith('statement')
  expect(bind).toHaveBeenCalledExactlyOnceWith(...params)
})

it('binds an empty parameter list and propagates binding errors', () => {
  const failure = new Error('bind failed')
  const bind = vi.fn(() => {
    throw failure
  })

  expect(() => bindD1({ prepare: () => ({ bind }) }, 'statement')).toThrow(failure)
  expect(bind).toHaveBeenCalledExactlyOnceWith()
})
