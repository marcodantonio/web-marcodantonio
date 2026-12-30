import { expect, test } from 'vitest'
import { locale } from '../src/i18n/locales'
import { toastLabels } from '../src/i18n/toast'

test.each([
  ['it', 'IT-CH', 'Notifiche', 'Chiudi notifica'],
  ['en', 'en-GB', 'Notifications', 'Dismiss notification'],
] as const)('uses the %s labels for the document language and its regional variants', (code, tag, title, dismiss) => {
  expect(toastLabels(code)).toEqual({ title, dismiss })
  expect(toastLabels(tag)).toEqual({ title, dismiss })
  expect(toastLabels(tag)).toBe(toastLabels(code))
  expect(locale.isLocale(tag)).toBe(false)
})

test('keeps the site default for missing and unsupported document languages', () => {
  expect(locale.fallback).toBe('it')
  expect(toastLabels('')).toEqual(toastLabels('it'))
  expect(toastLabels('pt-BR')).toEqual(toastLabels('it'))
  expect(toastLabels('constructor')).toEqual(toastLabels('it'))
})

test('treats the document language as a single tag, never an Accept-Language list', () => {
  for (const tag of ['en-US, it;q=0.5', 'IT-CH, en', 'it;q=1', 'en;q=1']) {
    expect(toastLabels(tag)).toBe(toastLabels(locale.fallback))
  }
})
