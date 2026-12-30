import { expect, test, vi } from 'vitest'
import { inboxUrl } from '../worker/lib/inbox-site'
import {
  createLocalMailbox,
  decideMailDelivery,
  deliverMailOnce,
  localInbox,
  prepareMailDelivery,
  readMailReceipt,
  requireSimulatedReceipt,
  resolveMailSender,
  submitCloudflareMail,
  submitMail,
} from '../worker/modules/mail-contract'

const letter = { to: 'recipient@example.test', subject: 'Test', text: 'Body' }

test('inbox mode needs only the local flag and always submits to the fixed loopback address', async () => {
  const fetchCapture = vi.fn().mockResolvedValue(Response.json({ status: 'simulated' }))
  vi.stubGlobal('fetch', fetchCapture)

  try {
    const inbox = localInbox({ MAIL_INBOX_DEV: '1' }, true)
    expect(inbox).not.toBeNull()
    await inbox?.capture({ ...letter, from: { email: 'host@example.test' }, to: [{ email: letter.to }] })
    expect(fetchCapture).toHaveBeenCalledExactlyOnceWith(
      inboxUrl,
      expect.objectContaining({ method: 'POST', redirect: 'manual' })
    )
  } finally {
    vi.unstubAllGlobals()
  }
})

test('inbox mode rejects conflicting settings and cannot be enabled outside development', () => {
  expect(localInbox({}, true)).toBeNull()
  expect(() => localInbox({ MAIL_INBOX_DEV: '1', SMTP_RELAY_URL: inboxUrl }, true)).toThrow('Invalid development')
  expect(() => localInbox({ MAIL_INBOX_DEV: '1' }, false)).toThrow('Invalid development')
  expect(() => localInbox({ MAIL_INBOX_DEV: '0' }, true)).toThrow('Invalid development')
  expect(() => localInbox({ SMTP_RELAY_URL: inboxUrl }, true)).toThrow('Invalid development')
  expect(() => localInbox({ MAIL_INBOX_DEV: '1', SMTP_RELAY_URL: 'https://relay.example.test' }, true)).toThrow(
    'Invalid development'
  )
})

test('a failed, empty or oversized receipt cannot confirm local delivery', async () => {
  const failed = new Response('unavailable', { status: 503 })
  await expect(readMailReceipt(failed)).resolves.toBeNull()
  expect(failed.bodyUsed).toBe(true)
  await expect(readMailReceipt(new Response(null, { status: 204 }))).resolves.toBeNull()
  const oversized = Response.json({ status: 'simulated', extra: 'x'.repeat(16 * 1024) })
  await expect(readMailReceipt(oversized)).resolves.toBeNull()
})

test('local capture never reports provider acceptance', async () => {
  const capture = vi.fn()
  await expect(submitMail(letter, { mode: 'local', capture })).resolves.toEqual({ status: 'simulated' })
  expect(capture).toHaveBeenCalledExactlyOnceWith(letter)
})

test('only a Cloudflare messageId confirms acceptance', async () => {
  const mode = 'cloudflare'
  const send = vi.fn().mockResolvedValue({ messageId: 'receipt' })
  await expect(submitMail(letter, { mode, send })).resolves.toEqual({ status: 'accepted', messageId: 'receipt' })
  expect(send).toHaveBeenCalledExactlyOnceWith(letter)

  for (const response of [null, true, { id: 'foreign' }, {}, { id: 1, messageId: 2 }, { messageId: '  ' }]) {
    send.mockResolvedValueOnce(response)
    await expect(submitMail(letter, { mode, send })).resolves.toEqual({ status: 'uncertain' })
  }

  send.mockRejectedValueOnce(new Error('offline'))
  await expect(submitMail(letter, { mode, send })).rejects.toThrow('offline')
})

test('a failed local capture is never interpreted as an explicit binding rejection', async () => {
  const capture = vi.fn().mockRejectedValue({ code: 'E_RATE_LIMIT_EXCEEDED' })
  await expect(deliverMailOnce(letter, { mode: 'local', capture })).resolves.toEqual({
    status: 'uncertain',
    code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN',
  })
  expect(capture).toHaveBeenCalledOnce()
})

test('only an explicit binding rejection releases a delivery intent for retry', async () => {
  for (const error of [{ code: 'E_RATE_LIMIT_EXCEEDED' }, new Error('E_SENDER_NOT_VERIFIED')]) {
    const send = vi.fn().mockRejectedValue(error)
    await expect(submitCloudflareMail(letter, { send })).resolves.toEqual({
      status: 'rejected',
      code: error instanceof Error ? error.message : error.code,
    })
    expect(send).toHaveBeenCalledExactlyOnceWith(letter)
  }
})

test('an ambiguous send is never repeated or exposed as a provider rejection', async () => {
  for (const error of [
    new TypeError('connection reset'),
    new DOMException('timeout', 'TimeoutError'),
    new Error('E_INTERNAL_SERVER_ERROR'),
    new Error('E_RATE_LIMIT_EXCEEDED: recipient@example.test'),
    Object.assign(new Error('E_RATE_LIMIT_EXCEEDED'), { code: 'E_UNKNOWN' }),
    'E_RATE_LIMIT_EXCEEDED',
  ]) {
    const send = vi.fn().mockRejectedValue(error)
    await expect(submitCloudflareMail(letter, { send })).resolves.toEqual({
      status: 'uncertain',
      code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN',
    })
    expect(send).toHaveBeenCalledOnce()
  }
})

test('a missing receipt blocks replay without suppressing a separate direct request', async () => {
  const send = vi.fn().mockResolvedValueOnce({ messageId: '  ' }).mockResolvedValueOnce({ messageId: 'next' })
  await expect(submitCloudflareMail(letter, { send })).resolves.toEqual({
    status: 'uncertain',
    code: 'MAIL_PROVIDER_RESPONSE_INVALID',
  })
  expect(send).toHaveBeenCalledOnce()
  await expect(submitCloudflareMail(letter, { send })).resolves.toEqual({ status: 'accepted', messageId: 'next' })
  expect(send).toHaveBeenCalledTimes(2)
})

test('an unsupported transport cannot send even with a valid-looking receipt', async () => {
  const send = vi.fn().mockResolvedValue({ messageId: 'receipt' })
  const transport = { mode: 'cloudflare' as const, send }
  Reflect.set(transport, 'mode', 'other')
  await expect(submitMail(letter, transport)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})

test('only the selected transport can confirm a delivery', () => {
  const inbox = localInbox({ MAIL_INBOX_DEV: '1' }, true)
  const simulated = { status: 'simulated' } as const
  const accepted = { status: 'accepted', messageId: 'receipt' } as const

  expect(decideMailDelivery(simulated, inbox)).toEqual({ action: 'complete', messageId: null })
  expect(decideMailDelivery(accepted, null)).toEqual({ action: 'complete', messageId: 'receipt' })
  expect(decideMailDelivery(accepted, inbox).action).toBe('reconcile')
  expect(decideMailDelivery(simulated, null).action).toBe('reconcile')
  expect(decideMailDelivery({ status: 'rejected', code: 'E_RECIPIENT_SUPPRESSED' }, null)).toEqual({
    action: 'retry',
    code: 'E_RECIPIENT_SUPPRESSED',
  })
  expect(decideMailDelivery({ status: 'uncertain', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' }, inbox).action).toBe(
    'reconcile'
  )
})

test('the configured local token is attached only to the loopback request', async () => {
  const token = crypto.randomUUID()
  const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ status: 'simulated' }))
  vi.stubGlobal('fetch', transport)

  try {
    const inbox = localInbox({ MAIL_INBOX_DEV: '1', MAIL_INBOX_TOKEN: token }, true)
    const send = vi.fn()
    const deliver = prepareMailDelivery({ ...letter, from: 'sender@example.test' }, { inbox, binding: { send } })
    await expect(deliver()).resolves.toEqual({ action: 'complete', messageId: null })
    expect(transport).toHaveBeenCalledExactlyOnceWith(
      inboxUrl,
      expect.objectContaining({ headers: expect.objectContaining({ 'x-inbox-token': token }) })
    )
    expect(transport.mock.calls[0]?.[1]?.body).not.toContain(token)
    expect(send).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})

test('preparing a cloud delivery has no side effects and keeps private intent fields out of the envelope', async () => {
  const send = vi.fn().mockResolvedValue({ messageId: 'provider-id' })
  const from = { email: 'host@example.test', name: 'Host' }
  const replyTo = { email: 'reply@example.test' }
  const headers = { 'X-Reference': 'opaque' }
  const deliver = prepareMailDelivery(
    {
      ...letter,
      from,
      to: [{ email: letter.to }, from],
      replyTo,
      html: '<p>Body</p>',
      tags: ['private'],
      idempotencyKey: 'private',
    },
    { binding: { send }, inbox: null, headers }
  )
  expect(send).not.toHaveBeenCalled()
  await expect(deliver()).resolves.toEqual({ action: 'complete', messageId: 'provider-id' })
  expect(send).toHaveBeenCalledExactlyOnceWith({
    ...letter,
    from,
    to: [letter.to, from],
    replyTo: replyTo.email,
    html: '<p>Body</p>',
    headers,
  })
})

test('cloud delivery preserves a plain reply address', async () => {
  const message = { ...letter, from: 'sender@example.test', replyTo: 'reply@example.test' }
  const send = vi.fn().mockResolvedValue({ messageId: 'provider-id' })
  const deliver = prepareMailDelivery(message, { inbox: null, binding: { send } })
  await expect(deliver()).resolves.toEqual({ action: 'complete', messageId: 'provider-id' })
  expect(send).toHaveBeenCalledExactlyOnceWith(message)
})

test('a cloud delivery requires a usable binding before taking ownership of a message', async () => {
  const message = { ...letter, from: 'sender@example.test' }
  expect(() => prepareMailDelivery(message, { inbox: null, binding: undefined })).toThrow()
  const send = vi.fn().mockRejectedValue({ code: 'E_RECIPIENT_SUPPRESSED' })
  const deliver = prepareMailDelivery(message, { inbox: null, binding: { send } })
  await expect(deliver()).resolves.toEqual({ action: 'retry', code: 'E_RECIPIENT_SUPPRESSED' })
  expect(send).toHaveBeenCalledExactlyOnceWith(message)
})

test('local delivery retains the intent and reply address without touching the cloud binding', async () => {
  const send = vi.fn()
  const capture = vi.fn()
  const inbox = { mode: 'local' as const, capture }
  const from = 'host@example.test'
  const replyTo = 'reply@example.test'
  const deliver = prepareMailDelivery(
    { ...letter, from, replyTo, idempotencyKey: 'intent' },
    { binding: { send }, inbox, headers: { 'X-Reference': 'cloud-only' } }
  )
  expect(capture).not.toHaveBeenCalled()
  await expect(deliver()).resolves.toEqual({ action: 'complete', messageId: null })
  expect(capture).toHaveBeenCalledExactlyOnceWith({
    ...letter,
    from: { email: from },
    to: [{ email: letter.to }],
    replyTo: { email: replyTo },
    idempotencyKey: 'intent',
  })
  const named = { email: from, name: 'Sender' }
  capture.mockRejectedValueOnce(new Error('unavailable'))
  const retry = prepareMailDelivery({ ...letter, from: named, to: [named] }, { binding: undefined, inbox })
  await expect(retry()).resolves.toEqual({ action: 'reconcile', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' })
  expect(capture).toHaveBeenLastCalledWith({ ...letter, from: named, to: [named] })
  expect(send).not.toHaveBeenCalled()
})

test('only a simulated receipt acknowledges a local capture, even with a provider id', async () => {
  for (const body of [null, true, {}, { status: 'accepted', messageId: 'provider-id' }]) {
    await expect(requireSimulatedReceipt(Response.json(body))).rejects.toThrow('Local mail capture failed')
  }

  await expect(requireSimulatedReceipt(Response.json({ status: 'simulated' }))).resolves.toBeUndefined()
})

test('a malformed explicit error code cannot release an intent through the error message', async () => {
  const send = vi.fn().mockRejectedValue(Object.assign(new Error('E_SENDER_NOT_VERIFIED'), { code: null }))
  await expect(submitCloudflareMail(letter, { send })).resolves.toEqual({
    status: 'uncertain',
    code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN',
  })
  expect(send).toHaveBeenCalledOnce()
})

test('concurrent and later callers share one prepared delivery receipt', async () => {
  const send = vi.fn().mockResolvedValue({ messageId: 'receipt' })
  const deliver = prepareMailDelivery({ ...letter, from: 'sender@example.test' }, { inbox: null, binding: { send } })
  const [first, concurrent] = await Promise.all([deliver(), deliver()])
  expect(first).toEqual({ action: 'complete', messageId: 'receipt' })
  expect(concurrent).toEqual(first)
  expect(await deliver()).toEqual(first)
  expect(send).toHaveBeenCalledOnce()
})

test('only an explicit refusal permits preparing a fresh delivery attempt', async () => {
  const message = { ...letter, from: 'sender@example.test' }
  const send = vi.fn().mockRejectedValueOnce({ code: 'E_RATE_LIMIT_EXCEEDED' }).mockResolvedValueOnce({})
  const options = { inbox: null, binding: { send } }
  const first = prepareMailDelivery(message, options)
  const refusal = await first()
  expect(refusal).toEqual({ action: 'retry', code: 'E_RATE_LIMIT_EXCEEDED' })
  expect(await first()).toBe(refusal)
  expect(send).toHaveBeenCalledOnce()

  const retry = prepareMailDelivery(message, options)
  const missing = await retry()
  expect(missing).toEqual({ action: 'reconcile', code: 'MAIL_PROVIDER_RESPONSE_INVALID' })
  expect(await retry()).toBe(missing)
  expect(send).toHaveBeenCalledTimes(2)
})

test('failed capture and conflicting receipts never authorize another send', async () => {
  const capture = vi.fn().mockRejectedValue(new Error('offline'))
  const inbox = { mode: 'local' as const, capture }
  const deliver = prepareMailDelivery({ ...letter, from: 'sender@example.test' }, { inbox, binding: undefined })
  const uncertain = { action: 'reconcile', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' }
  expect(await deliver()).toEqual(uncertain)
  expect(await deliver()).toEqual(uncertain)
  expect(capture).toHaveBeenCalledOnce()
  expect(decideMailDelivery({ status: 'rejected', code: 'E_VALIDATION_ERROR' }, inbox)).toEqual(uncertain)
  expect(decideMailDelivery({ status: 'rejected', code: 'other' }, null)).toEqual(uncertain)
  expect(decideMailDelivery({ status: 'simulated' }, null)).toEqual(uncertain)
  expect(decideMailDelivery({ status: 'simulated' }, inbox)).toMatchObject({ action: 'complete' })
  expect(decideMailDelivery({ status: 'accepted', messageId: 'id' }, null)).toMatchObject({ action: 'complete' })
  expect(decideMailDelivery({ status: 'accepted', messageId: '  ' }, null).action).toBe('reconcile')
})

test('a receipt read failure after submission cannot count as a provider rejection', async () => {
  const send = vi.fn().mockResolvedValue({
    get messageId() {
      throw new Error('E_RATE_LIMIT_EXCEEDED')
    },
  })
  const outcome = await submitCloudflareMail(letter, { send })
  expect(outcome).toEqual({ status: 'uncertain', code: 'MAIL_PROVIDER_RESPONSE_INVALID' })
  expect(send).toHaveBeenCalledOnce()
})

test('local mailboxes isolate captured copies from later edits and other previews', async () => {
  const draft = { ...letter, tags: ['preview'] }
  const inbox = createLocalMailbox<typeof draft>()
  const other = createLocalMailbox<typeof draft>()
  await expect(deliverMailOnce(draft, inbox)).resolves.toEqual({ status: 'simulated' })
  draft.tags.push('edited')
  expect(inbox.messages).toEqual([{ ...letter, tags: ['preview'] }])
  expect(other.messages).toEqual([])
})

test('a prepared attempt keeps the original addresses and headers while a claim is acquired', async () => {
  const sender = { email: 'host@example.test', name: 'Host' }
  const recipients = [{ email: letter.to }]
  const tags = ['access']
  const headers = { 'X-Reference': 'first' }
  const input = { ...letter, from: sender, to: recipients, replyTo: sender, tags }
  const send = vi.fn().mockResolvedValue({ messageId: 'receipt' })
  const capture = vi.fn()
  const inbox = { mode: 'local' as const, capture }
  const local = prepareMailDelivery(input, { inbox, binding: undefined })
  const cloud = prepareMailDelivery(input, { inbox: null, binding: { send }, headers })
  sender.email = 'changed@example.test'
  recipients.push({ email: 'other@example.test' })
  tags.push('changed')
  headers['X-Reference'] = 'second'
  expect(await local()).toEqual({ action: 'complete', messageId: null })
  expect(await cloud()).toEqual({ action: 'complete', messageId: 'receipt' })
  const original = { email: 'host@example.test', name: 'Host' }
  expect(capture).toHaveBeenCalledExactlyOnceWith({
    ...letter,
    from: original,
    to: [{ email: letter.to }],
    replyTo: original,
    tags: ['access'],
  })
  expect(send).toHaveBeenCalledExactlyOnceWith({
    ...letter,
    from: original,
    to: [letter.to],
    replyTo: original,
    headers: { 'X-Reference': 'first' },
  })
})

test('reentrant delivery observes the same immutable decision without a second dispatch', async () => {
  const message = { ...letter, from: 'sender@example.test' }
  let nested: Promise<unknown> | undefined
  const send = vi.fn(async () => {
    nested = deliver()

    return { messageId: 'receipt' }
  })
  const deliver = prepareMailDelivery(message, { inbox: null, binding: { send } })
  const pending = deliver()
  const decision = await pending
  expect(nested).toBe(pending)
  expect(decision).toEqual({ action: 'complete', messageId: 'receipt' })
  expect(Reflect.set(decision, 'action', 'retry')).toBe(false)
  expect(await deliver()).toEqual({ action: 'complete', messageId: 'receipt' })
  expect(send).toHaveBeenCalledOnce()
})

test('an unreadable provider error leaves the claim closed', async () => {
  const send = vi.fn().mockRejectedValue({
    get code() {
      throw new Error('E_RATE_LIMIT_EXCEEDED')
    },
  })
  const deliver = prepareMailDelivery({ ...letter, from: 'sender@example.test' }, { inbox: null, binding: { send } })
  const result = await deliver()
  expect(result).toEqual({ action: 'reconcile', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' })
  expect(await deliver()).toBe(result)
  expect(send).toHaveBeenCalledOnce()
})

test('sender configuration keeps one mailbox and its optional display name', () => {
  expect(resolveMailSender('  Shop + Team <notice+ops@example.test>  ')).toEqual({
    email: 'notice+ops@example.test',
    name: 'Shop + Team',
  })
  expect(resolveMailSender({ email: ' sender@example.test ', name: ' Équipe ' })).toEqual({
    email: 'sender@example.test',
    name: 'Équipe',
  })
  expect(resolveMailSender('sender@example.test')).toEqual({ email: 'sender@example.test' })
  expect(resolveMailSender({ name: 'Shop' })).toBeNull()
})

test('unsafe sender configuration fails before either transport can take ownership', () => {
  const send = vi.fn()
  const capture = vi.fn()
  const inbox = { mode: 'local' as const, capture }

  for (const from of [
    ' ',
    'sender@example.test\r\n',
    'one@example.test,two@example.test',
    'a..b@example.test',
    '.a@example.test',
    'a.@example.test',
    'a@-example.test',
    'a@example-.test',
    'a@localhost',
    'sender@example.test;victim',
    { email: 'sender@example.test', name: '  ' },
    { email: 'sender@example.test', name: 'Shop@other.test' },
    'a'.repeat(65) + '@example.test',
    'a@example..test',
    'sender@example.test <other@example.test>',
    { email: 'sender@example.test', name: 'Shop\nBcc: other@example.test' },
    { email: 'sender@example.test', name: 'Other <address>' },
    { email: 'Shop <sender@example.test>' },
  ]) {
    expect(resolveMailSender(from)).toBeNull()
    expect(() => prepareMailDelivery({ ...letter, from }, { binding: { send }, inbox: null })).toThrow(
      'Invalid mail sender'
    )
    expect(() => prepareMailDelivery({ ...letter, from }, { binding: undefined, inbox })).toThrow('Invalid mail sender')
  }

  expect(send).not.toHaveBeenCalled()
  expect(capture).not.toHaveBeenCalled()
})

test('a provider error carrying acceptance evidence cannot authorize a duplicate attempt', async () => {
  for (const evidence of [{ messageId: 'possible-delivery' }, { success: true }, { status: 'accepted' }]) {
    const send = vi.fn().mockRejectedValue({ code: 'E_RATE_LIMIT_EXCEEDED', ...evidence })
    const attempt = prepareMailDelivery({ ...letter, from: 'sender@example.test' }, { binding: { send }, inbox: null })
    const uncertain = { action: 'reconcile', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' }
    expect(await Promise.all([attempt(), attempt()])).toEqual([uncertain, uncertain])
    expect(send).toHaveBeenCalledOnce()
  }
})

test('a failed local receipt cannot confirm simulation or fall back to Cloudflare', async () => {
  for (const failure of [{ success: false }, { error: 'failed' }]) {
    await expect(requireSimulatedReceipt(Response.json({ status: 'simulated', ...failure }))).rejects.toThrow(
      'Local mail capture failed'
    )
  }
})

test('conflicting or unsafe provider receipts require reconciliation without a second send', async () => {
  for (const receipt of [
    { messageId: 'id', status: 'simulated' },
    { messageId: 'id', success: false },
    { messageId: 'id', error: 'failure' },
    { messageId: 'id\r\nextra' },
  ]) {
    const send = vi.fn().mockResolvedValue(receipt)
    const attempt = prepareMailDelivery({ ...letter, from: 'sender@example.test' }, { binding: { send }, inbox: null })
    const uncertain = { action: 'reconcile', code: 'MAIL_PROVIDER_RESPONSE_INVALID' }
    expect(await attempt()).toEqual(uncertain)
    expect(await attempt()).toEqual(uncertain)
    expect(send).toHaveBeenCalledOnce()
  }
})

test('rejects line breaks before delivery or inbox capture', () => {
  const options = { binding: { send: vi.fn() }, inbox: null }
  const message = { from: 'sender@example.test', to: 'recipient@example.test', subject: 'Hello', text: 'Example' }

  for (const change of [{ subject: 'Hello\r\nBcc: other@example.test' }, { replyTo: 'reply@example.test\n' }]) {
    expect(() => prepareMailDelivery({ ...message, ...change }, options)).toThrow('Invalid mail header')
  }

  expect(options.binding.send).not.toHaveBeenCalled()
})
