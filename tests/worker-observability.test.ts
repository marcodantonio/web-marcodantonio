import { expect, test, vi } from 'vitest'
import { healthCheck } from '../worker/lib/health'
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

test('diagnostics keep fixed labels and strip sensitive text', () => {
  const output = vi.spyOn(console, 'error').mockImplementation(() => undefined)

  try {
    logFailure('API request', 'server_error')
    logFailure('contact: delivery failed')
    expect(output.mock.calls).toEqual([['API request', 'server_error'], ['contact: delivery failed']])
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
