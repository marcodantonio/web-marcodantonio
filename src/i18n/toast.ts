import { toastCopy } from './toast-labels'
import { createCatalog } from './catalog'
import { locale } from './locales'

type ToastLabels = { title: string; dismiss: string }

const labels = createCatalog<(typeof locale.languages)[number], ToastLabels>(toastCopy)

/** The document may carry a regional language tag, unlike a stored preference. */
export function toastLabels(language: string) {
  return labels(locale.preferred({ documentLanguage: language }))
}
