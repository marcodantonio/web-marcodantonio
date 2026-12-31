import { inboxUrl } from '../lib/inbox-site.ts'
import type { MailContent } from './mail-templates.ts'

function unsafeHeader(value: string) {
  return /[\p{Cc}\u2028\u2029]/u.test(value)
}

function validMailbox(email: string) {
  const [local, domain, extra] = email.split('@')

  if (!local || !domain || extra !== undefined || email.length > 254 || local.length > 64) {
    return false
  }

  if (
    !/^[a-z0-9.!#$%&'*+/=?^_{|}~-]+$/iu.test(local) ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..')
  ) {
    return false
  }

  const labels = domain.split('.')

  return labels.length > 1 && labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/iu.test(label))
}

/** Resolve one configured sender. Structured addresses must keep the display name separate. */
export function resolveMailSender(value: unknown): { email: string; name?: string } | null {
  let email: unknown
  let name: unknown

  if (typeof value === 'string') {
    if (unsafeHeader(value)) {
      return null
    }

    const named = /^([^<>]+)<([^<>]+)>$/u.exec(value.trim())
    email = named ? named[2] : value
    name = named?.[1]
  } else if (value && typeof value === 'object' && 'email' in value) {
    email = value.email
    name = 'name' in value ? value.name : undefined
  }

  if (typeof email !== 'string' || unsafeHeader(email) || !validMailbox(email.trim())) {
    return null
  }

  if (name === undefined) {
    return { email: email.trim() }
  }

  if (typeof name !== 'string' || !name.trim() || unsafeHeader(name) || /[<>@]/u.test(name)) {
    return null
  }

  return { email: email.trim(), name: name.trim() }
}

function reportsFailure(receipt: object) {
  // A resolved receipt with an error code proves neither acceptance nor a safe retry.
  return (
    ('success' in receipt && receipt.success !== true) ||
    ('error' in receipt && receipt.error != null) ||
    ('code' in receipt && receipt.code != null)
  )
}

function validMessageId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !unsafeHeader(value)
}

type MailTransport<Message> =
  | { mode: 'local'; capture: (message: Message) => unknown }
  | { mode: 'cloudflare'; send: (message: Message) => Promise<unknown> }

/** Only a provider receipt proves acceptance. Keep transport errors available to the caller's retry policy. */
export async function submitMail<Message extends { subject: string }>(
  message: Message,
  transport: MailTransport<Message>
) {
  if (transport.mode === 'local') {
    await transport.capture(message)

    return { status: 'simulated' } as const
  }

  if (transport.mode !== 'cloudflare') {
    throw new Error('Unsupported mail transport')
  }

  const response = await transport.send(message)
  // Once send resolves, even a throwing receipt accessor cannot establish a rejection.
  try {
    if (
      !response ||
      typeof response !== 'object' ||
      !('messageId' in response) ||
      ('status' in response && response.status !== 'accepted') ||
      reportsFailure(response)
    ) {
      return { status: 'uncertain' } as const
    }

    const messageId = response.messageId

    if (validMessageId(messageId)) {
      return { status: 'accepted', messageId } as const
    }
  } catch {
    return { status: 'uncertain' } as const
  }

  return { status: 'uncertain' } as const
}

/** Only a definite rejection can release an existing intent for another attempt. */
export type MailOutcome =
  | { status: 'accepted'; messageId: string }
  | { status: 'simulated' }
  | { status: 'rejected'; code: string }
  | { status: 'uncertain'; code: 'mail_provider_response_invalid' | 'mail_provider_outcome_unknown' }

const rejections = new Set([
  'E_VALIDATION_ERROR',
  'E_FIELD_MISSING',
  'E_TOO_MANY_RECIPIENTS',
  'E_TOO_MANY_ATTACHMENTS',
  'E_SENDER_NOT_VERIFIED',
  'E_RECIPIENT_NOT_ALLOWED',
  'E_RECIPIENT_SUPPRESSED',
  'E_ACCOUNT_SUSPENDED',
  'E_SENDER_DOMAIN_NOT_AVAILABLE',
  'E_CONTENT_TOO_LARGE',
  'E_RATE_LIMIT_EXCEEDED',
  'E_DAILY_LIMIT_EXCEEDED',
  'E_HEADER_NOT_ALLOWED',
  'E_HEADER_USE_API_FIELD',
  'E_HEADER_VALUE_INVALID',
  'E_HEADER_VALUE_TOO_LONG',
  'E_HEADER_NAME_INVALID',
  'E_HEADERS_TOO_LARGE',
  'E_HEADERS_TOO_MANY',
])

function providerRejectionCode(error: unknown) {
  // Some binding errors carry only an exact code as the message. Never match fragments or override an unknown code.
  try {
    if (
      error &&
      typeof error === 'object' &&
      ('messageId' in error ||
        ('success' in error && error.success === true) ||
        ('status' in error && error.status === 'accepted'))
    ) {
      return null
    }

    const candidate =
      error && typeof error === 'object' && 'code' in error
        ? error.code
        : error instanceof Error && error.name === 'Error'
          ? error.message
          : undefined

    return typeof candidate === 'string' && rejections.has(candidate) ? candidate : null
  } catch {
    // An unreadable provider error cannot prove that the message was refused.
    return null
  }
}

/** One transport call. The caller owns any durable claim, reconciliation and retry, never the transport. */
export async function deliverMailOnce<Message extends { subject: string }>(
  message: Message,
  transport: MailTransport<Message>
): Promise<MailOutcome> {
  try {
    const result = await submitMail(message, transport)

    return result.status === 'uncertain' ? { status: 'uncertain', code: 'mail_provider_response_invalid' } : result
  } catch (error) {
    const code = transport.mode === 'cloudflare' ? providerRejectionCode(error) : null

    return code ? { status: 'rejected', code } : { status: 'uncertain', code: 'mail_provider_outcome_unknown' }
  }
}

/** One mailbox per local preview or test. Never retain recipient data in a global store. */
export function createLocalMailbox<Message extends { subject: string }>() {
  const messages: Message[] = []

  return {
    mode: 'local' as const,
    messages,
    capture(message: Message) {
      messages.push(structuredClone(message))
    },
  }
}

/** Use the binding's native envelope, including named addresses and custom headers. */
export function submitCloudflareMail<Message extends { subject: string }>(
  message: Message,
  binding: { send(letter: NoInfer<Message>): Promise<unknown> }
) {
  return deliverMailOnce(message, { mode: 'cloudflare', send: (letter) => binding.send(letter) })
}

type InboxAddress = { email: string; name?: string | undefined }
type InboxLetter = MailContent & {
  from: InboxAddress
  to: InboxAddress[]
  replyTo?: InboxAddress
  tags?: string[]
  idempotencyKey?: string
}

export type InboxEnv = {
  MAIL_INBOX_DEV?: string | undefined
  SMTP_RELAY_URL?: string | undefined
  MAIL_INBOX_TOKEN?: string | undefined
}

/** The flag opts in locally. Reject conflicting overrides and always use the fixed inbox address. */
export function localInbox(env: InboxEnv, development: boolean) {
  if (env.MAIL_INBOX_DEV === undefined && env.SMTP_RELAY_URL === undefined) {
    return null
  }

  const token = env.MAIL_INBOX_TOKEN
  const conflictingRelay = env.SMTP_RELAY_URL !== undefined

  if (!development || env.MAIL_INBOX_DEV !== '1' || conflictingRelay) {
    throw new Error('Invalid development mail inbox configuration')
  }

  return {
    mode: 'local' as const,
    async capture(letter: InboxLetter) {
      const response = await fetch(inboxUrl, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(receiptTimeoutMs),
        headers: {
          'content-type': 'application/json',
          ...(token ? { 'x-inbox-token': token } : {}),
        },
        body: JSON.stringify(letter),
      })
      await requireSimulatedReceipt(response)
    },
  }
}

/** Local capture must acknowledge simulation explicitly, even on a successful HTTP response. */
export async function requireSimulatedReceipt(response: Response) {
  const receipt = await readMailReceipt(response)

  if (
    !receipt ||
    typeof receipt !== 'object' ||
    !('status' in receipt) ||
    receipt.status !== 'simulated' ||
    reportsFailure(receipt)
  ) {
    throw new Error('Local mail capture failed')
  }
}

/** Bound the receipt even for chunked responses. */
export async function readMailReceipt(response: Response): Promise<unknown> {
  if (!response.ok || !response.body) {
    await response.body?.cancel()

    return null
  }

  const bytes = new Uint8Array(16 * 1024)
  let size = 0

  for await (const chunk of response.body) {
    if (size + chunk.byteLength > bytes.length) {
      return null
    }

    bytes.set(chunk, size)
    size += chunk.byteLength
  }

  const receipt: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)))

  return receipt
}

type DeliveryLetter = Omit<InboxLetter, 'from' | 'to' | 'replyTo'> & {
  from: string | InboxAddress
  to: string | InboxAddress[]
  replyTo?: string | InboxAddress
}

type DeliveryOptions = {
  inbox: ReturnType<typeof localInbox>
  binding: { send(letter: EmailMessageBuilder): Promise<unknown> } | undefined
  headers?: Record<string, string> | undefined
}

/** Retry means a fresh attempt is safe after the caller rechecks its own claim and credentials. */
export function decideMailDelivery(outcome: MailOutcome, inbox: DeliveryOptions['inbox']) {
  if (inbox && outcome.status === 'simulated') {
    return { action: 'complete', messageId: null } as const
  }

  if (!inbox && outcome.status === 'accepted' && validMessageId(outcome.messageId)) {
    return { action: 'complete', messageId: outcome.messageId } as const
  }

  if (!inbox && outcome.status === 'rejected' && rejections.has(outcome.code)) {
    return { action: 'retry', code: outcome.code } as const
  }

  const code = outcome.status === 'uncertain' ? outcome.code : 'mail_provider_outcome_unknown'

  return { action: 'reconcile', code } as const
}

function inboxAddress(address: string | InboxAddress) {
  return typeof address === 'string' ? { email: address } : address
}

function cloudAddress(address: string | InboxAddress) {
  if (typeof address === 'string') {
    return address
  }

  return address.name ? { email: address.email, name: address.name } : address.email
}

type DeliveryDecision = ReturnType<typeof decideMailDelivery>

const receiptTimeoutMs = 10_000

/** A timeout cannot cancel provider acceptance. Keep the original intent closed to replay. */
async function awaitReceipt(submit: () => Promise<MailOutcome>): Promise<MailOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<MailOutcome>((resolve) => {
    timer = setTimeout(() => resolve({ status: 'uncertain', code: 'mail_provider_outcome_unknown' }), receiptTimeoutMs)
  })

  try {
    return await Promise.race([submit(), timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Bind the receipt to its original transport and share one immutable decision per attempt. */
function singleAttempt(submit: () => Promise<MailOutcome>, inbox: DeliveryOptions['inbox']) {
  let attempt: Promise<DeliveryDecision> | undefined

  return () => {
    // Assign the promise before invoking provider code, even when it calls back synchronously.
    attempt ??= Promise.resolve()
      .then(() => awaitReceipt(submit))
      .then((outcome) => Object.freeze(decideMailDelivery(outcome, inbox)))

    return attempt
  }
}

/** Preparation never sends. Only the owner may start a fresh attempt after a definite rejection. */
export function prepareMailDelivery(
  { from, to, replyTo, ...content }: DeliveryLetter,
  { inbox, binding, headers }: DeliveryOptions
): () => Promise<DeliveryDecision> {
  const sender = resolveMailSender(from)

  if (!sender) {
    throw new Error('Invalid mail sender')
  }

  const recipients = typeof to === 'string' ? [to] : to
  const addresses = replyTo === undefined ? recipients : [...recipients, replyTo]

  if (
    !recipients.length ||
    unsafeHeader(content.subject) ||
    addresses.some((address) =>
      typeof address === 'string'
        ? unsafeHeader(address) || !validMailbox(address)
        : unsafeHeader(address.email) || !validMailbox(address.email) || unsafeHeader(address.name ?? '')
    ) ||
    Object.entries(headers ?? {}).some(([key, value]) => unsafeHeader(key) || unsafeHeader(value))
  ) {
    throw new Error('Invalid mail header')
  }

  if (inbox) {
    // A durable claim may be acquired after preparation. Freeze the envelope at that boundary.
    const letter = structuredClone({
      ...content,
      from: sender,
      to: typeof to === 'string' ? [{ email: to }] : to,
      ...(replyTo ? { replyTo: inboxAddress(replyTo) } : {}),
    })

    return singleAttempt(() => deliverMailOnce(letter, inbox), inbox)
  }

  if (typeof binding?.send !== 'function') {
    throw new Error('Cloudflare Email Service binding missing')
  }

  // Local tags and intent keys may contain private data. Only explicitly prepared headers can leave the site.
  const letter = {
    from: cloudAddress(sender),
    to: typeof to === 'string' ? to : to.map(cloudAddress),
    subject: content.subject,
    text: content.text,
    ...(content.html ? { html: content.html } : {}),
    ...(replyTo ? { replyTo: cloudAddress(replyTo) } : {}),
    ...(headers ? { headers: { ...headers } } : {}),
  }

  return singleAttempt(() => submitCloudflareMail(letter, binding), null)
}
