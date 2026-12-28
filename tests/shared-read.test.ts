import { expect, test, vi } from 'vitest'
import { sharedRead } from '../src/lib/resources/shared-read'

test('shares only pending work for one key, without tying other readers to the first signal', async () => {
  const result = Promise.withResolvers<string>()
  const load = vi.fn<(key: string, signal: AbortSignal) => Promise<string>>(() => result.promise)
  const read = sharedRead(load)
  const first = new AbortController()
  const a = read('a', first.signal)
  const b = read('a')
  const c = read('b')

  expect(load).toHaveBeenCalledTimes(2)
  first.abort()
  await expect(a).rejects.toBe(first.signal.reason)
  expect(load.mock.calls[0]![1].aborted).toBe(false)
  result.resolve('done')
  await expect(Promise.all([b, c])).resolves.toEqual(['done', 'done'])
  await read('a')
  expect(load).toHaveBeenCalledTimes(3)
})

test('drops a canceled generation even if the underlying operation finishes after a replacement starts', async () => {
  const old = Promise.withResolvers<number>()
  const next = Promise.withResolvers<number>()
  const load = vi
    .fn<(key: number, signal: AbortSignal) => Promise<number>>(() => next.promise)
    .mockReturnValueOnce(old.promise)
  const read = sharedRead(load)
  const owner = new AbortController()
  const a = read(1, owner.signal)
  const b = read(1, owner.signal)
  owner.abort()
  expect(load.mock.calls[0]![1].aborted).toBe(true)
  await expect(a).rejects.toBe(owner.signal.reason)
  await expect(b).rejects.toBe(owner.signal.reason)
  await expect(read(1, owner.signal)).rejects.toBe(owner.signal.reason)
  const current = read(1)
  old.resolve(0)
  await old.promise
  const another = read(1)
  next.resolve(1)
  await expect(Promise.all([current, another])).resolves.toEqual([1, 1])
  expect(load).toHaveBeenCalledTimes(2)
})

test('releases failed reads and removes cancellation listeners on completion', async () => {
  const caller = new AbortController()
  const failure = new Error('offline')
  const load = vi.fn<(key: string, signal: AbortSignal) => Promise<number>>(() => Promise.resolve(7))
  load.mockRejectedValueOnce(failure).mockImplementationOnce(() => {
    throw failure
  })
  const read = sharedRead(load)

  await expect(Promise.all([read('key'), read('key')])).rejects.toBe(failure)
  await expect(read('key')).rejects.toBe(failure)
  await expect(read('key', caller.signal)).resolves.toBe(7)
  caller.abort()
  expect(load.mock.calls[2]![1].aborted).toBe(false)
  expect(load).toHaveBeenCalledTimes(3)
})
