import { expect, test, vi } from 'vitest'
import { logFailure, sanitizeLogMessage } from '../worker/lib/safe-log'

test('redacts quoted fields and keeps formatted diagnostics bounded and on one line', () => {
  for (const key of ['access_token', 'password', 'cookie', 'api_key']) {
    const message = JSON.stringify({ [key]: 'hidden value' })
    const output = sanitizeLogMessage(message)

    expect(output).not.toContain('hidden')
    expect(output).toContain('[REDACTED]')
  }

  expect(sanitizeLogMessage('token=x '.repeat(400)).length).toBeLessThanOrEqual(2000)
  expect(sanitizeLogMessage('a\u2028b\u2029c')).toBe('a b c')
})

test('redacts both failure arguments before writing to the console', () => {
  const sink = vi.spyOn(console, 'error').mockImplementation(() => undefined)

  try {
    logFailure('request', 'Authorization: Basic hidden')
    expect(sink).toHaveBeenCalledWith('request', '[REDACTED]')
  } finally {
    sink.mockRestore()
  }
})
