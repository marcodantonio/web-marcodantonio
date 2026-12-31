import { expect, test } from 'vitest'
import { locale } from '../src/i18n/locales'
import { localizedHome } from '../worker/lib/home-language'
import { scheduledTime } from '../worker/lib/scheduled-time'

test('keeps campaign parameters only and rejects a nonnumeric trigger time', () => {
  const response = localizedHome(
    new Request('https://site.example/?utm_source=public&token=private', { headers: { 'Accept-Language': 'it' } }),
    locale
  )
  expect(response.headers.get('Location')).toBe('/it?utm_source=public')
  const before = Date.now()
  expect(scheduledTime({ scheduledTime: NaN })).toBeGreaterThanOrEqual(before)
})
