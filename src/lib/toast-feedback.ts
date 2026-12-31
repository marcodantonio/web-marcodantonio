import { showToast } from '../components/ui/toast-host'
import { toastLabels } from '../i18n/toast'
import { feedback, type FeedbackKind } from './feedback'

/** Deliver localized text without announcing blank updates. */
export function notify(kind: FeedbackKind, message: string) {
  const result = feedback(kind, message)

  if (result.message) {
    showToast(result, toastLabels)
  }

  return result
}
