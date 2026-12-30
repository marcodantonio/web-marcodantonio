import { createCatalog } from './catalog'
import { locale } from './locales'

type ToastLabels = { title: string; dismiss: string }

const labels = createCatalog<(typeof locale.languages)[number], ToastLabels>({
  it: { title: 'Notifiche', dismiss: 'Chiudi notifica' },
  en: { title: 'Notifications', dismiss: 'Dismiss notification' },
})

/** The document may carry a regional language tag, unlike a stored preference. */
export function toastLabels(language: string) {
  return labels(locale.preferred({ documentLanguage: language }))
}
