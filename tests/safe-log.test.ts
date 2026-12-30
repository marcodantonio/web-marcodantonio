import { expect, test, vi } from 'vitest'
import { logFailure, sanitizeLogMessage } from '../worker/lib/safe-log'

test('redacts quoted fields and keeps formatted diagnostics bounded and on one line', () => {
  for (const key of [
    'access_token',
    'password',
    'cookie',
    'api_key',
    'otp',
    'passcode',
    'verificationCode',
    'recovery_code',
  ]) {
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
    expect(sink).toHaveBeenCalledOnce()
    expect(JSON.parse(String(sink.mock.calls[0]?.[0]))).toEqual({
      level: 'error',
      message: 'request',
      category: '[REDACTED]',
      timestamp: expect.any(String),
    })
  } finally {
    sink.mockRestore()
  }
})

test('provider credentials are redacted even without an accompanying field name', () => {
  for (const prefix of ['sk_live', 'sk_test', 'rk_live', 'rk_test', 'whsec']) {
    const value = prefix + '_' + 'hidden'
    expect(sanitizeLogMessage('provider ' + value)).toBe('provider [REDACTED]')
  }
})
