import { Resend } from 'resend'
import type { ErrorCode } from '@/i18n'
import { siteProfile } from '@/site'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'
import { verifyTurnstile } from '../lib/turnstile'
import { validateString } from '../lib/validate'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (sign) => ENTITIES[sign] ?? sign)

const refuse = (error: ErrorCode, status: number) => Response.json({ error }, { status })

/** Sends the contact form. A refusal carries an error code, and the page shows the text in its language. */
export async function sendContact(request: Request, env: Env): Promise<Response> {
  const { headers } = request

  if (!isTrustedOrigin(getRequestOrigin(headers), headers.get('host'))) {
    return refuse('security', 403)
  }

  if (!consumeRateLimit(getClientFingerprint(headers), { limit: 3, windowMs: 15 * 60 * 1000 }).allowed) {
    return refuse('limit', 429)
  }

  const form = await request.formData().catch(() => new FormData())

  if (!(await verifyTurnstile(form.get('cf-turnstile-response'), env))) {
    return refuse('security', 403)
  }

  const senderEmail = form.get('senderEmail')
  const message = form.get('message')

  if (!validateString(senderEmail, 500) || !EMAIL_RE.test(senderEmail) || !validateString(message, 5000)) {
    return refuse('invalid', 400)
  }

  try {
    const { error } = await new Resend(env.RESEND_API_KEY).emails.send({
      from: env.CONTACT_FROM_EMAIL ?? 'Portfolio Contact <onboarding@resend.dev>',
      to: siteProfile.email,
      subject: `New message from ${senderEmail}`,
      replyTo: senderEmail,
      html: `
        <p><strong>From:</strong> ${escapeHtml(senderEmail)}</p>
        <hr />
        <p>${escapeHtml(message).replace(/\n/g, '<br>')}</p>
      `,
    })

    // The service reports a refused message here. It does not throw.
    if (error) {
      throw new Error(error.message)
    }
  } catch (error) {
    console.error('contact: delivery failed', error)

    return refuse('failed', 502)
  }

  return Response.json({})
}
