import { expect, test, vi } from 'vitest'
import { bindingFailure } from '../worker/lib/rate-limit-http.ts'

test('the native quota keeps route keys separate and returns only the public failure fields', async () => {
  const limit = vi
    .fn<RateLimit['limit']>()
    .mockResolvedValueOnce({ success: true })
    .mockResolvedValueOnce({ success: false })
    .mockRejectedValueOnce(new Error('private'))
  const binding = { limit }
  expect(await bindingFailure(binding, '  ')).toBeUndefined()
  const denial = await bindingFailure(binding, 'POST:visits:2001:db8::1')
  expect(denial?.status).toBe(429)
  expect(denial?.headers.get('Retry-After')).toBe('60')
  expect(await denial?.json()).toEqual({
    code: 'rate_limited',
    message: expect.stringMatching(/\S/u),
  })
  const failure = await bindingFailure(binding, 'DELETE:visits:2001:db8::1')
  expect(failure?.status).toBe(503)
  expect(failure?.headers.has('Retry-After')).toBe(false)
  expect(await failure?.json()).toEqual({
    code: 'service_unavailable',
    message: expect.stringMatching(/\S/u),
  })
  expect(limit.mock.calls.map(([options]) => options.key)).toEqual([
    'anonymous',
    'POST:visits:2001:db8::1',
    'DELETE:visits:2001:db8::1',
  ])
})
