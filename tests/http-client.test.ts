import { afterEach, expect, it, vi } from 'vitest'
import { requestWithTimeout } from '../src/lib/http-client'

afterEach(() => {
  vi.restoreAllMocks()
})

it.each([502, 503, 504])('discards HTTP %i once and returns the last response intact', async (status) => {
  const first = new Response('discard', { status })
  const last = new Response('keep', { status })
  const send = vi.fn().mockResolvedValueOnce(first).mockResolvedValue(last)
  expect(await requestWithTimeout({}, send)).toBe(last)
  expect(first.bodyUsed).toBe(true)
  expect(await last.text()).toBe('keep')
  expect(send).toHaveBeenCalledTimes(2)
})

it.each(['POST', 'PATCH', 'PUT', 'DELETE'])('never repeats %s', async (method) => {
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
  await requestWithTimeout({ method }, send)
  expect(send).toHaveBeenCalledTimes(1)
  const failure = new TypeError('offline')
  send.mockClear().mockRejectedValue(failure)
  await expect(requestWithTimeout({ method }, send)).rejects.toBe(failure)
  expect(send).toHaveBeenCalledTimes(1)
})

it('retries a network failure once with a fresh deadline', async () => {
  const failure = new TypeError('offline')
  const send = vi.fn().mockRejectedValue(failure)
  await expect(requestWithTimeout({ method: 'head' }, send)).rejects.toBe(failure)
  expect(send).toHaveBeenCalledTimes(2)
  expect(send.mock.calls[0]?.[0]).not.toBe(send.mock.calls[1]?.[0])
})

it('retries a timed out read with a live signal', async () => {
  const deadline = new AbortController()
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal)
  const send = vi.fn(async (signal: AbortSignal) => {
    deadline.abort(new DOMException('deadline', 'TimeoutError'))
    signal.throwIfAborted()

    return new Response()
  })
  expect((await requestWithTimeout({}, send)).ok).toBe(true)
  expect(timeout).toHaveBeenCalledWith(10_000)
  expect(send).toHaveBeenCalledTimes(2)
})

it('propagates caller cancellation before and during a request', async () => {
  const caller = new AbortController()
  const reason = new TypeError('canceled')
  const send = vi.fn(async (signal: AbortSignal) => {
    caller.abort(reason)
    signal.throwIfAborted()

    return new Response()
  })
  const init = { signal: caller.signal }
  await expect(requestWithTimeout(init, send)).rejects.toBe(reason)
  await expect(requestWithTimeout(init, send)).rejects.toBe(reason)
  expect(send).toHaveBeenCalledTimes(1)
})

it('preserves server retry instructions and permanent errors', async () => {
  const busy = new Response(null, { status: 503, headers: { 'Retry-After': '60' } })
  const denied = new Response(null, { status: 401 })
  const error = new Error('invalid')
  const send = vi.fn().mockResolvedValueOnce(busy).mockResolvedValueOnce(denied).mockRejectedValue(error)
  expect(await requestWithTimeout({}, send)).toBe(busy)
  expect(await requestWithTimeout({}, send)).toBe(denied)
  await expect(requestWithTimeout({}, send)).rejects.toBe(error)
  expect(send).toHaveBeenCalledTimes(3)
})
