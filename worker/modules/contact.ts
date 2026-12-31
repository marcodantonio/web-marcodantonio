import { z } from 'astro/zod'
import { contactMail } from './mail-templates'
import { failure, json } from '../lib/http-response'
import { logFailure } from '../lib/safe-log'
import { rateLimitKey } from '../lib/rate-limit-decision'
import { bindingFailure, limitFailure } from '../lib/rate-limit-http'
import { localInbox, prepareMailDelivery, type InboxEnv } from './mail-contract'
import type { ErrorCode } from '@/i18n/resources'
import { contactSender, siteEmail } from '@/site-identity'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'
import { verifyTurnstile } from '../lib/turnstile'
import { challengeFailure } from '../lib/turnstile-response'
import { contactFingerprint, contactValue, validContactEmail, validContactMessage } from '@/lib/contact-form'

const contactSchema = z.object({
  submissionId: z.string().uuid(),
  senderEmail: z.string().refine(validContactEmail),
  message: z.string().refine(validContactMessage),
})
const refuse: (error: ErrorCode, status: number) => Response = failure

async function deliverContact(env: Env & InboxEnv, url: URL, fields: z.infer<typeof contactSchema>) {
  const { submissionId, senderEmail, message } = fields
  const local = !import.meta.env.PROD && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
  const inbox = localInbox(env, local)

  if (!inbox && typeof env.EMAIL?.send !== 'function') {
    return 'failed' as const
  }

  const content = contactMail(senderEmail, message)
  const deliver = prepareMailDelivery(
    { from: contactSender, to: siteEmail, replyTo: senderEmail, ...content },
    { inbox, binding: env.EMAIL }
  )
  const db = env.DB
  const fingerprint = await contactFingerprint(senderEmail, message, submissionId)
  const claim = await db
    .prepare('INSERT INTO contact_delivery (submission_id, fingerprint) VALUES (?, ?) ON CONFLICT DO NOTHING')
    .bind(submissionId, fingerprint)
    .run()

  if (claim.meta.changes !== 1) {
    const prior = await db
      .prepare('SELECT fingerprint, accepted FROM contact_delivery WHERE submission_id = ?')
      .bind(submissionId)
      .first<{ fingerprint: string; accepted: number }>()

    if (prior && prior.fingerprint !== fingerprint) {
      return 'invalid' as const
    }

    return prior?.accepted === 1 ? undefined : ('uncertain' as const)
  }

  // A crash or missing receipt leaves the claim closed to any further send.
  const result = await deliver()

  if (result.action === 'reconcile') {
    return 'uncertain' as const
  }

  // A late response cannot release or confirm a different draft or an already completed claim.
  const transition =
    result.action === 'retry'
      ? 'DELETE FROM contact_delivery WHERE submission_id = ? AND fingerprint = ? AND accepted = 0'
      : 'UPDATE contact_delivery SET accepted = 1 WHERE submission_id = ? AND fingerprint = ? AND accepted = 0'
  const saved = await db.prepare(transition).bind(submissionId, fingerprint).run()

  if (saved.meta.changes !== 1) {
    return 'uncertain' as const
  }

  return result.action === 'retry' ? ('failed' as const) : undefined
}

/** Sends the contact form. A refusal carries an error code, and the page shows the text in its language. */
export async function sendContact(request: Request, env: Env): Promise<Response> {
  const { headers } = request

  if (!isTrustedOrigin(getRequestOrigin(headers), headers.get('host'))) {
    return refuse('security', 403)
  }

  const key = rateLimitKey(getClientFingerprint(headers), 'contact')
  const limited = await bindingFailure(env.CONTACT_RATE_LIMIT, key)

  if (limited) {
    return limited
  }

  const { allowed, retryAfterSeconds } = consumeRateLimit(key, { limit: 3, windowMs: 15 * 60 * 1000 })

  if (!allowed) {
    return limitFailure(retryAfterSeconds)
  }

  const form = await request.formData().catch(() => new FormData())

  const proof = await verifyTurnstile(contactValue(form, 'cf-turnstile-response'), env, request, 'contact')
  const unproven = challengeFailure(proof, 'security')

  if (unproven) {
    return unproven
  }

  const fields = contactSchema.safeParse({
    submissionId: contactValue(form, 'submissionId'),
    senderEmail: contactValue(form, 'senderEmail'),
    message: contactValue(form, 'message'),
  })

  if (!fields.success) {
    return refuse('invalid', 400)
  }

  const error = await deliverContact(env, new URL(request.url), fields.data).catch(() => 'uncertain' as const)

  if (error === 'invalid') {
    return refuse(error, 400)
  }

  if (error) {
    logFailure('contact: delivery failed')

    return refuse(error, 502)
  }

  return json({})
}
