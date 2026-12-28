import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight } from '@/components/ui/icons'
import {
  contactEmailLimit,
  contactFingerprint,
  contactMessageLimit,
  contactValue,
  validContactEmail,
  validContactMessage,
} from '@/lib/contact-form'
import { decodeHttpError } from '@/lib/http-client'
import { notify } from '@/lib/toast-feedback'
import Guard, { type GuardHandle } from '@/components/guard'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/form-field'
import ElasticTitle from '@/features/stage/elastic-title'
import type { Copy, ErrorCode } from '@/i18n'
import { siteProfile, socialLinks } from '@/site'
import { useLanguage } from '@/contexts/language-context'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { spellWord } from '@/features/stage/lib/signal'

const CONTACT_ACTION = '/api/contact'
const SOCIALS = [{ href: `mailto:${siteProfile.email}`, label: siteProfile.email }, ...socialLinks]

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

/** Contact form and direct links for the last chapter of the home page. */
export default function Contact() {
  const { lang, t } = useLanguage()
  const currentCopy = useRef(t)
  useLayoutEffect(() => {
    currentCopy.current = t
  }, [t])

  const [pending, setPending] = useState(false)
  const sending = useRef(false)
  const [guard, setGuard] = useState<GuardHandle | null>(null)

  async function deliver(form: FormData): Promise<ErrorCode | undefined> {
    const sender = contactValue(form, 'senderEmail')
    const message = contactValue(form, 'message')

    if (!validContactEmail(sender) || !validContactMessage(message)) {
      return 'invalid'
    }

    const token = await guard?.getToken().catch(() => null)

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

      if ('error' in result) {
        const error = decodeHttpError(result)?.code

        if (error === 'security' || error === 'invalid' || error === 'limit' || error === 'failed') {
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

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (sending.current) {
      return
    }

    const form = event.currentTarget
    sending.current = true
    setPending(true)

    try {
      const error = await deliver(new FormData(form))
      showContactResult(currentCopy.current, error, form)
    } finally {
      sending.current = false
      setPending(false)
    }
  }

  return (
    <section data-chapter="contact" id="contact" aria-labelledby="contact-title">
      <div data-part="sheet" data-side={TEXT_SIDE.contact}>
        <ElasticTitle id="contact-title" text={`${t.contact.title} ${t.contact.titleEm}`} />
        <p key={lang} data-part="copy" data-size="large">
          {t.contact.sub}
        </p>
        <form
          method="post"
          action={CONTACT_ACTION}
          encType="multipart/form-data"
          data-part="contact-form"
          aria-busy={pending}
          aria-labelledby="contact-title"
          onFocus={() => guard?.prepare()}
          onSubmit={handleSubmit}
        >
          <Input
            id="contact-email"
            label={t.contact.email}
            name="senderEmail"
            type="email"
            required
            readOnly={pending}
            maxLength={contactEmailLimit}
            autoComplete="email"
          />
          <Textarea
            id="contact-message"
            label={t.contact.message}
            name="message"
            required
            readOnly={pending}
            maxLength={contactMessageLimit}
            rows={4}
          />
          <Guard id="contact-guard" action="contact" ref={setGuard} />
          <Button type="submit" loading={pending}>
            {pending ? t.contact.sending : t.contact.send}
            <ArrowRight aria-hidden="true" />
          </Button>
        </form>
        <ul data-part="socials">
          {SOCIALS.map(({ href, label }) => (
            <li key={href}>
              <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
