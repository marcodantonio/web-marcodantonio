import { mock } from 'node:test'
import { expect, test } from 'vitest'
import { rateLimitAllows, consumeBinding } from '../worker/lib/rate-limit-decision'

test('the last attempt is allowed and the next one is rejected', () => {
  expect(rateLimitAllows({ attempt: 3, limit: 3 })).toBe(true)
  expect(rateLimitAllows({ attempt: 4, limit: 3 })).toBe(false)
})

test('the native binding receives the original key exactly once per attempt', async () => {
  const limit = mock.fn(async ({ key }: { key: string }) => ({ success: key === 'allowed' }))

  expect(await consumeBinding({ limit }, 'allowed')).toBe(true)
  expect(await consumeBinding({ limit }, 'blocked')).toBe(false)
  expect(limit.mock.callCount()).toBe(2)
})

test('binding failures propagate without retry', async () => {
  const limit = mock.fn(async () => {
    throw new Error('unavailable')
  })

  await expect(consumeBinding({ limit }, 'account')).rejects.toThrow('unavailable')
  expect(limit.mock.callCount()).toBe(1)
})
