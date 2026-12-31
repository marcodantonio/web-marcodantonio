import { matchesErrorLog } from './diagnostic'
import { expect, test, vi } from 'vitest'
import { healthCheck, readinessReply } from '../worker/lib/health'
import { logFailure, sanitizeLogMessage } from '../worker/lib/safe-log'

test('health reports only the result and a fresh ISO timestamp', () => {
  const start = Date.now()

  for (const result of [healthCheck(), healthCheck(false)]) {
    expect(new Date(result.timestamp).toISOString()).toBe(result.timestamp)
    expect(Date.parse(result.timestamp)).toBeGreaterThanOrEqual(start)
    expect(Object.keys(result).sort()).toEqual(['ok', 'timestamp'])
  }

  expect(healthCheck().ok).toBe(true)
  expect(healthCheck(false).ok).toBe(false)
})

test('readiness names the failed dependency and hides its error', async () => {
  const output = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const database = (first: () => Promise<unknown>) => ({ prepare: () => ({ first }) }) as unknown as D1Database
  const files = { head: async () => null } as unknown as R2Bucket
  const fail = async () => Promise.reject(new Error('private detail'))

  try {
    const ready = await readinessReply(
      database(async () => 1),
      files
    )
    expect(ready.status).toBe(200)
    expect(ready.headers.get('cache-control')).toContain('no-store')
    await expect(ready.json()).resolves.toMatchObject({ ok: true, checks: { d1: true, r2: true } })
    const failed = await readinessReply(database(fail))
    expect(failed.status).toBe(503)
    await expect(failed.json()).resolves.toMatchObject({ ok: false, checks: { d1: false } })
    expect(JSON.stringify(output.mock.calls)).not.toContain('private detail')
  } finally {
    output.mockRestore()
  }
})

test('diagnostics keep fixed labels and strip sensitive text', () => {
  const output = vi.spyOn(console, 'error').mockImplementation(() => undefined)

  try {
    logFailure('API request', 'internal_error')
    logFailure('contact: delivery failed')
    expect(output.mock.calls).toHaveLength(2)
    expect(matchesErrorLog(output.mock.calls[0]!, 'API request', 'internal_error')).toBe(true)
    expect(matchesErrorLog(output.mock.calls[1]!, 'contact: delivery failed')).toBe(true)
  } finally {
    output.mockRestore()
  }

  expect(sanitizeLogMessage('')).toBe('[REDACTED]')
  expect(sanitizeLogMessage('a'.repeat(2200))).toHaveLength(2000)
  expect(sanitizeLogMessage('boom token=hidden')).toBe('boom token=[REDACTED]')

  for (const input of [
    'Bearer hidden',
    'eyJabc.hidden.xyz',
    'https://example.test/a?x=hidden',
    '/checkin/hidden',
    'hidden@example.test',
    'api_key=hidden',
    'Cookie: a=1; b=hidden',
  ]) {
    expect(sanitizeLogMessage(input)).not.toContain('hidden')
  }

  expect(sanitizeLogMessage('a\r\nb')).toBe('a b')
})
