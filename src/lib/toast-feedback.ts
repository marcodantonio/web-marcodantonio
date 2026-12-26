import { toast } from 'sonner'
import { feedback, type FeedbackKind } from './feedback'

/** Sonner owns the live region. A nested alert would announce the same text twice. */
export function notify(kind: FeedbackKind, message: string) {
  const result = feedback(kind, message)

  if (result.message) {
    toast[result.kind](result.message)
  }
}
