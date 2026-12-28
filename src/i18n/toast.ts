import { locale } from './locales'

const labels = {
  it: { title: 'Notifiche', dismiss: 'Chiudi notifica' },
  en: { title: 'Notifications', dismiss: 'Dismiss notification' },
} satisfies Record<(typeof locale.languages)[number], { title: string; dismiss: string }>

/** The document may carry a regional language tag, unlike a stored preference. */
export function toastLabels(language: string) {
  return labels[locale.detect(language)]
}
