import { mock } from 'node:test'
import { expect, it } from 'vitest'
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
  const publish = mock.fn((token: string) => token)
  const fail = mock.fn()
  const events = turnstileEvents(publish, fail)
  expect(events).toMatchObject({ retry: 'never', 'refresh-expired': 'never', 'refresh-timeout': 'never' })
  events.callback('  ')
  events.callback('a'.repeat(2049))
  events['error-callback']()
  events['expired-callback']()
  events['timeout-callback']()
  expect(fail.mock.callCount()).toBe(5)
  expect(publish.mock.callCount()).toBe(0)
  events.callback(' proof ')
  expect(publish.mock.calls.map(({ arguments: args }) => args)).toEqual([['proof']])
})
