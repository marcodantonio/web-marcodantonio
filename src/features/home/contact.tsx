import { useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { notify } from '@/lib/toast-feedback'
import Guard, { type GuardHandle } from '@/components/guard'
import ElasticTitle from '@/features/stage/elastic-title'
import type { Copy, ErrorCode } from '@/i18n'
import { siteProfile, socialLinks } from '@/site'
import { useLanguage } from '@/contexts/language-context'
import { TEXT_SIDE } from '@/features/stage/lib/palette'
import { spellWord } from '@/features/stage/lib/signal'

const SOCIALS = [{ href: `mailto:${siteProfile.email}`, label: siteProfile.email }, ...socialLinks]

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
  const [pending, setPending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const guardRef = useRef<GuardHandle>(null)

  async function deliver(form: FormData): Promise<ErrorCode | undefined> {
    const token = await guardRef.current!.getToken().catch(() => null)

    if (!token) {
      return 'security'
    }

    form.set('cf-turnstile-response', token)

    try {
      const response = await fetch('/api/contact', { method: 'POST', body: form })

      return ((await response.json()) as { error?: ErrorCode }).error
    } catch {
      return 'offline'
    }
  }

  async function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (pending) {
      return
    }

    setPending(true)
    const error = await deliver(new FormData(event.currentTarget))

    setPending(false)
    showContactResult(t, error, formRef.current)
  }

  return (
    <section data-chapter="contact" id="contact" aria-labelledby="contact-title">
      <div data-part="sheet" data-side={TEXT_SIDE.contact}>
        <ElasticTitle id="contact-title" text={`${t.contact.title} ${t.contact.titleEm}`} />
        <p key={lang} data-part="copy" data-size="large">
          {t.contact.sub}
        </p>
        <form
          ref={formRef}
          data-part="contact-form"
          onFocus={() => guardRef.current?.prepare()}
          onSubmit={handleSubmit}
        >
          <label htmlFor="contact-email">{t.contact.email}</label>
          <input id="contact-email" name="senderEmail" type="email" required maxLength={500} autoComplete="email" />
          <label htmlFor="contact-message">{t.contact.message}</label>
          <textarea id="contact-message" name="message" required maxLength={5000} rows={4} />
          <Guard id="contact-guard" ref={guardRef} />
          <button type="submit" data-part="action" disabled={pending}>
            {pending ? t.contact.sending : t.contact.send}
            <ArrowRight aria-hidden="true" />
          </button>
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
