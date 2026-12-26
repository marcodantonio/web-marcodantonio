import { expect, test, vi } from 'vitest'
import { applicationLog } from '../worker/lib/safe-log'

test('redacts labels before application formatting and retains console channels', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const info = vi.spyOn(console, 'log').mockImplementation(() => undefined)

  try {
    applicationLog('warn', 'token=hidden', (message) => [message, { status: 429 }])
    applicationLog('info', 'a\nb', (message) => [JSON.stringify({ message })])
    expect(warn).toHaveBeenCalledWith('token=[REDACTED]', { status: 429 })
    expect(info).toHaveBeenCalledWith('{"message":"a b"}')
  } finally {
    warn.mockRestore()
    info.mockRestore()
  }
})
