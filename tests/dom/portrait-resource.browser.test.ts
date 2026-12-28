import { expect, it, vi } from 'vitest'
import { readPortrait } from '../../src/features/stage/lib/pictures'

it('stops image decoding only when the last stage leaves', async ({ onTestFinished }) => {
  const decoding = Promise.withResolvers<void>()
  const decode = vi.fn(() => decoding.promise)
  const removeAttribute = vi.fn()
  vi.stubGlobal(
    'Image',
    class {
      decode = decode
      removeAttribute = removeAttribute
    }
  )

  onTestFinished(() => {
    vi.unstubAllGlobals()
  })

  const first = new AbortController()
  const last = new AbortController()
  const a = readPortrait(first.signal)
  const b = readPortrait(last.signal)
  expect(decode).toHaveBeenCalledOnce()
  first.abort()
  await expect(a).rejects.toBe(first.signal.reason)
  expect(removeAttribute).not.toHaveBeenCalled()
  last.abort()
  await expect(b).rejects.toBe(last.signal.reason)
  expect(removeAttribute).toHaveBeenCalledWith('src')
  decoding.resolve()
})
