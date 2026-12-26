import { submitMail } from './mail-contract'
import type { ErrorCode } from '@/i18n'
import { siteProfile } from '@/site'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'
import { verifyTurnstile } from '../lib/turnstile'
import { validateString } from '../lib/validate'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')

const refuse = (error: ErrorCode, status: number) => Response.json({ error }, { status })

async function sendViaResend(env: Env, senderEmail: string, message: string): Promise<boolean> {
  const key = env.RESEND_API_KEY?.trim()

  if (!key) {
    return false
  }

  const letter = {
    from: env.CONTACT_FROM_EMAIL ?? 'Portfolio Contact <onboarding@resend.dev>',
    to: siteProfile.email,
    subject: `New message from ${senderEmail}`,
    reply_to: senderEmail,
    html: `
        <p><strong>From:</strong> ${escapeHtml(senderEmail)}</p>
        <hr />
        <p>${escapeHtml(message).replaceAll(/\r\n?|\n/g, '<br>')}</p>
      `,
  }

  const result = await submitMail(letter, {
    mode: 'resend',
    send: async (payload) => {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok || !response.body) {
        await response.body?.cancel()

        return null
      }

      // Resend acknowledges a send with a small JSON object. Bound even chunked responses.
      const bytes = new Uint8Array(16 * 1024)
      let size = 0

      for await (const chunk of response.body) {
        if (size + chunk.byteLength > bytes.length) {
          return null
        }

        bytes.set(chunk, size)
        size += chunk.byteLength
      }

      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size))) as unknown
    },
  })

  return result.status === 'accepted'
}

/** Sends the contact form. A refusal carries an error code, and the page shows the text in its language. */
export async function sendContact(request: Request, env: Env): Promise<Response> {
  const { headers } = request

  if (!isTrustedOrigin(getRequestOrigin(headers), headers.get('host'))) {
    return refuse('security', 403)
  }

  if (!consumeRateLimit(`contact:${getClientFingerprint(headers)}`, { limit: 3, windowMs: 15 * 60 * 1000 }).allowed) {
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

  const accepted = await sendViaResend(env, senderEmail, message).catch(() => false)

  if (!accepted) {
    console.error('contact: delivery failed')

    return refuse('failed', 502)
  }

  return Response.json({})
}
