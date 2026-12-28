import { expect, it, vi } from 'vitest'
import { turnstileEvents } from '../src/lib/turnstile-script'
import { normalizeTurnstileToken } from '../src/lib/turnstile-token'

it('Siteverify accepts only nonempty strings up to 2048 characters', () => {
  const limit = 'a'.repeat(2048)
  expect(normalizeTurnstileToken(' ' + limit + ' ')).toBe(limit)

  for (const invalid of [undefined, null, 42, '  ', limit + 'a']) {
    expect(normalizeTurnstileToken(invalid)).toBeUndefined()
  }
})

it('explicit checks reject invalid answers and require manual retry', () => {
  const publish = vi.fn((token: string) => token)
  const fail = vi.fn()
  const events = turnstileEvents(publish, fail)
  expect(events).toMatchObject({ retry: 'never', 'refresh-expired': 'never', 'refresh-timeout': 'never' })
  events.callback('  ')
  events.callback('a'.repeat(2049))
  events['error-callback']()
  events['expired-callback']()
  events['timeout-callback']()
  expect(fail).toHaveBeenCalledTimes(5)
  expect(publish).not.toHaveBeenCalled()
  events.callback(' proof ')
  expect(publish).toHaveBeenCalledExactlyOnceWith('proof')
})
