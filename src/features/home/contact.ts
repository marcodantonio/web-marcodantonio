import { contactFingerprint, contactValue, validContactEmail, validContactMessage } from '@/lib/contact-form'
import { decodeHttpError } from '@/lib/http-client'
import { notify } from '@/lib/toast-feedback'
import type { Copy, ErrorCode } from '@/i18n/resources'
import { bindGuard } from '@/components/guard'
import { pendingButtons } from '@/components/ui/native-button'
import { spellWord } from '@/features/stage/lib/signal'

const CONTACT_ACTION = '/api/contact'

// Keep unresolved drafts across reloads without storing their address or text.
const pendingIds = new Map<string, string>()

function submissionFor(key: string) {
  let id = pendingIds.get(key)

  try {
    id = localStorage.getItem(key) ?? id
  } catch {
    // Storage may be disabled. Keep the claim for this page session.
  }

  id ??= crypto.randomUUID()
  pendingIds.set(key, id)

  try {
    localStorage.setItem(key, id)
  } catch {
    // The in-memory ID still protects retries on this page.
  }

  return id
}

function clearSubmission(key: string, id: string) {
  pendingIds.delete(key)

  try {
    if (localStorage.getItem(key) === id) {
      localStorage.removeItem(key)
    }
  } catch {
    // Storage availability cannot change a confirmed outcome.
  }
}

/** Keep the message available for a retry unless delivery succeeded. */
export function showContactResult(t: Copy, error: ErrorCode | undefined, form: Pick<HTMLFormElement, 'reset'> | null) {
  if (error) {
    notify('error', t.errors[error])
    return
  }

  notify('success', t.contact.sent)
  spellWord(t.stage.thanks)
  form?.reset()
}

/** Lock the original fields during delivery and preserve drafts unless receipt is confirmed. */
export function bindContact(form: HTMLFormElement, copy: () => Copy, signal: AbortSignal) {
  const tokenFor = bindGuard(form, 'contact', signal)
  const submit = form.querySelector('button')!
  const fields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea')
  const label = submit.firstChild!
  let pending = false
  function translate() {
    label.textContent = pending ? copy().contact.sending : copy().contact.send
  }

  async function deliver(form: FormData): Promise<ErrorCode | undefined> {
    const sender = contactValue(form, 'senderEmail')
    const message = contactValue(form, 'message')

    if (!validContactEmail(sender) || !validContactMessage(message)) {
      return 'invalid'
    }

    const token = await tokenFor().catch(() => null)

    if (!token) {
      return 'security'
    }

    form.set('cf-turnstile-response', token)

    try {
      const key = 'contact:' + (await contactFingerprint(sender, message))
      const id = submissionFor(key)
      form.set('submissionId', id)
      const response = await fetch(CONTACT_ACTION, {
        method: 'POST',
        mode: 'same-origin',
        redirect: 'error',
        body: form,
      })
      const result: unknown = await response.json().catch(() => null)

      if (!result || typeof result !== 'object' || Array.isArray(result)) {
        return 'uncertain'
      }

      if (!response.ok || 'code' in result) {
        const error = decodeHttpError(result)?.code

        if (error === 'rate_limited') return 'limit'
        if (error === 'service_unavailable') return 'failed'
        if (error === 'security' || error === 'invalid' || error === 'failed') {
          return error
        }

        return 'uncertain'
      }

      // Only a confirmed receipt ends this submission.
      if (response.status !== 200 || Object.keys(result).length !== 0) {
        return 'uncertain'
      }

      clearSubmission(key, id)

      return undefined
    } catch {
      return 'uncertain'
    }
  }

  form.addEventListener(
    'submit',
    async (event) => {
      event.preventDefault()

      if (pending) {
        return
      }

      pending = true
      const restore = pendingButtons([submit])
      form.setAttribute('aria-busy', 'true')
      for (const field of fields) {
        field.readOnly = true
      }

      translate()
      try {
        const error = await deliver(new FormData(form))

        if (!signal.aborted) {
          showContactResult(copy(), error, form)
        }
      } finally {
        pending = false
        restore()

        for (const field of fields) {
          field.readOnly = false
        }

        form.setAttribute('aria-busy', 'false')
        translate()
      }
    },
    { signal }
  )

  return translate
}
