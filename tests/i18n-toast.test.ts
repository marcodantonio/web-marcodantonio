import { expect, test } from 'vitest'
import { locale } from '../src/i18n/locales'
import { toastLabels } from '../src/i18n/toast'

const labels = [
  ['it', 'IT-CH', 'Notifiche', 'Chiudi notifica'],
  ['en', 'en-GB', 'Notifications', 'Dismiss notification'],
  ['fr', 'fr-CA', 'Notifications', 'Fermer la notification'],
  ['es', 'es-MX', 'Notificaciones', 'Cerrar notificación'],
  ['de', 'de-AT', 'Benachrichtigungen', 'Benachrichtigung schließen'],
] as const

test.each(labels.filter(([code]) => locale.isLocale(code)))(
  'uses the %s labels for the document language and its regional variants',
  (code, tag, title, dismiss) => {
    expect(toastLabels(code)).toEqual({ title, dismiss })
    expect(toastLabels(tag)).toEqual({ title, dismiss })
    expect(toastLabels(tag)).toBe(toastLabels(code))
    expect(locale.isLocale(tag)).toBe(false)
  }
)

test('keeps the site default for missing and unsupported document languages', () => {
  for (const tag of ['', 'pt-BR', 'constructor']) {
    expect(toastLabels(tag)).toEqual(toastLabels(locale.fallback))
  }
})

test('treats the document language as a single tag, never an Accept-Language list', () => {
  for (const tag of ['en-US, it;q=0.5', 'IT-CH, en', 'it;q=1', 'en;q=1']) {
    expect(toastLabels(tag)).toBe(toastLabels(locale.fallback))
  }
})
