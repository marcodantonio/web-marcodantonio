import { afterEach, expect, it, vi } from 'vitest'
import { httpFailure } from '../worker/lib/http-adapters'
import { decodeHttpError, readHttpError, requestSignal, requestWithTimeout, requireOk } from '../src/lib/http-client'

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

it('combines each deadline with caller cancellation and keeps its reason', () => {
  const caller = new AbortController()
  const first = requestSignal(caller.signal)
  const second = requestSignal(caller.signal)
  const reason = new Error('left page')

  expect(first).not.toBe(second)
  caller.abort(reason)
  expect(first.reason).toBe(reason)
  expect(second.reason).toBe(reason)
  expect(() => requestSignal(caller.signal)).toThrow(reason)
})

it('leaves successful responses untouched and reads error details only on failure', async () => {
  const success = new Response('keep')
  const message = vi.fn((response: Response) => response.text())

  expect(await requireOk(success, message)).toBe(success)
  expect(success.bodyUsed).toBe(false)
  expect(message).not.toHaveBeenCalled()

  const failed = new Response('unavailable', { status: 503 })
  await expect(requireOk(failed, 'offline')).rejects.toThrow('offline')
  expect(failed.bodyUsed).toBe(false)
  await expect(requireOk(failed, message)).rejects.toThrow('unavailable')
  expect(message).toHaveBeenCalledTimes(1)
})

it('reads only the public code and message of a Worker failure', () => {
  const failure = httpFailure(429, 'limit', 'Wait', 'r1', { internal: true })
  expect(decodeHttpError(failure.body)).toStrictEqual({ code: 'limit', message: 'Wait' })
  expect(decodeHttpError(httpFailure(403, 'no_consent').body)).toStrictEqual({
    code: 'no_consent',
    message: 'Forbidden.',
  })
  expect(decodeHttpError({ code: ' limit ', message: 'Wait' })).toStrictEqual({ code: 'limit', message: 'Wait' })
})
it('rejects incomplete or nested error payloads', () => {
  for (const body of [
    null,
    [],
    'invalid',
    {},
    { error: 'only text' },
    { error: { code: 'limit', message: 'Wait' } },
    { code: 'limit' },
    { message: 'Wait' },
    { code: ' ', message: 'Bad' },
    { code: 'limit', message: 4 },
  ]) {
    expect(decodeHttpError(body)).toBeNull()
  }
})

it('reads a Fetch error once and lets consumers recover from unreadable bodies', async () => {
  const response = Response.json(httpFailure(400, 'invalid', 'Invalid').body, { status: 400 })

  await expect(readHttpError(response)).resolves.toStrictEqual({ code: 'invalid', message: 'Invalid' })
  expect(response.bodyUsed).toBe(true)
  await expect(readHttpError(response)).resolves.toBeNull()
  await expect(readHttpError(new Response('offline', { status: 503 }))).resolves.toBeNull()
})

it('reads only code and message and ignores unrelated fields', () => {
  const fields = { code: 'invalid', message: 'Invalid' }

  expect(decodeHttpError(fields)).toStrictEqual(fields)
  expect(decodeHttpError({ ...fields, error: 'old' })).toStrictEqual(fields)
  expect(decodeHttpError({ ...fields, error: { code: 'old', message: 'Old' } })).toStrictEqual(fields)
})
