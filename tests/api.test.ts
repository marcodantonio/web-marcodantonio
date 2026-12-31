/// <reference types="@cloudflare/vitest-plugin/types" />
import { matchesErrorLog } from './diagnostic'
import { createScheduledController, createExecutionContext, runInDurableObject } from 'cloudflare:test'
import { env as local } from 'cloudflare:workers'
import { expect, afterAll, beforeAll, beforeEach, onTestFinished, test, vi } from 'vitest'
import { MOST, PACE } from '@/features/explore/lib/steps'
import { siteProfile } from '@/site'
import schema from '../migrations/0001_init.sql?raw'
import reportSql from '../scripts/visits-report.sql?raw'
import api, { answer, type Crowd } from '../worker/api'
import worker from '../worker/index'
import { readMailReceipt } from '../worker/modules/mail-contract'
import { readWorkersAIResponse } from '../worker/lib/workers-ai'

const render = vi.hoisted(() => vi.fn())
vi.mock('@astrojs/cloudflare/entrypoints/server', () => ({ default: { fetch: render } }))

const ORIGIN = 'https://marcodantonio.it'
const realFetch = globalThis.fetch
/** What the server asked from other services. */
let asked: { host: string; body: string }[] = []
let checkPasses = true
let cvExists = true
const sendMail = vi.fn<(letter: EmailMessageBuilder) => Promise<unknown>>()
const contactLimit = vi.fn<RateLimit['limit']>()
const publicLimit = vi.fn<RateLimit['limit']>()
const runModel = vi.fn<(model: string, input: unknown) => Promise<unknown>>()
let visitor = 0

// The deployed configuration infers literal strings. Override only known binding names on a test copy.
const env: Env = { ...local }
Object.assign(env, {
  TURNSTILE_SECRET_KEY: 'test-challenge',
  EMAIL: { send: sendMail },
  CONTACT_RATE_LIMIT: { limit: contactLimit },
  PUBLIC_RATE_LIMIT: { limit: publicLimit },
  AI: { run: runModel },
} satisfies Partial<Record<keyof Env, unknown>>)

/** The provider answers for the page and the form of the last request. */
let sent: Request

/** Each call comes from a new address, so the request limits do not mix the tests. */
async function call(path: string, { headers, ...init }: RequestInit = {}) {
  const request = new Request(ORIGIN + path, {
    ...init,
    headers: {
      host: 'marcodantonio.it',
      origin: ORIGIN,
      'cf-connecting-ip': `10.0.0.${++visitor}`,
      ...(headers as Record<string, string>),
    },
  })
  sent = request
  const response = await answer(request, env)

  if (!response) {
    throw new Error(`${path} has no answer`)
  }

  return response
}

const post = (path: string, body: unknown, headers = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(body), headers })

function form(fields: Record<string, string>) {
  const body = new FormData()

  Object.entries({ submissionId: crypto.randomUUID(), 'cf-turnstile-response': 'token', ...fields }).forEach(
    ([name, value]) => body.set(name, value)
  )

  return body
}

beforeAll(async () => {
  for (const statement of schema
    .replace(/--.*$/gm, '')
    .split(';')
    .filter((part) => part.trim())) {
    await env.DB.prepare(statement).run()
  }

  globalThis.fetch = async (input, init) => {
    const request = new Request(input as RequestInfo, init)
    const { host } = new URL(request.url)

    asked.push({ host, body: await request.text() })

    if (host === 'challenges.cloudflare.com') {
      const { hostname, pathname } = new URL(sent.url)

      return Response.json({ success: checkPasses, hostname, action: pathname.split('/').at(-1) })
    }

    return new Response(cvExists ? '%PDF' : null, { status: cvExists ? 200 : 404 })
  }
})

afterAll(() => {
  globalThis.fetch = realFetch
})

beforeEach(async () => {
  ;[asked, checkPasses, cvExists] = [[], true, true]
  sendMail.mockReset().mockResolvedValue({ messageId: 'accepted' })
  contactLimit.mockReset().mockResolvedValue({ success: true })
  publicLimit.mockReset().mockResolvedValue({ success: true })
  runModel.mockReset().mockResolvedValue({ response: '{"answer":"**Marco** knows Java."}' })
  // The local D1 binding is shared even when a test fails before it can revoke consent.
  await env.DB.prepare('DELETE FROM visit_events').run()
})

test('the first page sends a visitor who prefers English to the English page, and keeps the source of the visit', async () => {
  const home = (headers: Record<string, string>) => answer(new Request(`${ORIGIN}/?utm_source=cv`, { headers }), env)
  const moved = await home({ 'accept-language': 'en-US,en;q=0.9' })

  expect(moved?.status).toBe(307)
  expect(moved?.headers.get('location')).toBe('/en?utm_source=cv')
  expect((await home({ 'accept-language': 'it-IT' }))?.headers.get('location')).toBe('/it?utm_source=cv')
  expect((await home({ 'accept-language': 'en-US', cookie: 'a=1; lang=it' }))?.headers.get('location')).toBe(
    '/it?utm_source=cv'
  )
})

test('the public quota blocks before the handler, separates routes and fails closed', async () => {
  const headers = { 'cf-connecting-ip': '192.0.2.33' }
  publicLimit.mockResolvedValueOnce({ success: false }).mockRejectedValueOnce(new Error('unavailable'))
  const blocked = await post('/api/contact', {}, headers)
  expect(blocked.status).toBe(429)
  expect(blocked.headers.get('retry-after')).toBe('60')
  expect(await blocked.json()).toEqual({ code: 'rate_limited', message: expect.stringMatching(/\S/u) })
  expect(contactLimit).not.toHaveBeenCalled()
  expect((await post('/api/personai', {}, headers)).status).toBe(503)
  expect((await call('/api/health')).status).toBe(200)
  expect(publicLimit).toHaveBeenCalledTimes(2)
  expect(publicLimit.mock.calls[0]).not.toEqual(publicLimit.mock.calls[1])
  expect(asked).toHaveLength(0)
})

test('both entrypoints answer API requests before delegating static pages', async () => {
  const assets = vi.fn()
  const bindings = { ...env, ASSETS: { ...env.ASSETS, fetch: assets } }
  const context = createExecutionContext()
  const incoming = (path: string) => new Request(ORIGIN + path) as Parameters<typeof api.fetch>[0]
  const wrongMethod = incoming('/api/personai')

  expect((await api.fetch(wrongMethod, bindings)).status).toBe(405)
  expect((await worker.fetch(wrongMethod, bindings, context)).status).toBe(405)
  expect(assets).not.toHaveBeenCalled()
  expect(render).not.toHaveBeenCalled()

  const page = incoming('/privacy?lang=it')
  const asset = new Response('asset')
  const rendered = new Response('page')
  assets.mockResolvedValueOnce(asset)
  render.mockResolvedValueOnce(rendered)
  expect(await api.fetch(page, bindings)).toBe(asset)
  expect(assets).toHaveBeenCalledExactlyOnceWith(page)
  expect(await worker.fetch(page, bindings, context)).toBe(rendered)
  expect(render).toHaveBeenCalledExactlyOnceWith(page, bindings, context)
})

test.each([
  ['/api/contact', 'POST'],
  ['/api/personai', 'POST'],
  ['/api/scores', 'GET, HEAD, POST'],
  ['/api/visits', 'POST, DELETE'],
  ['/api/crowd', 'GET, HEAD'],
  ['/cv/en', 'GET, HEAD'],
])('an unsupported method on %s advertises the available handlers', async (path, allowed) => {
  const response = await call(path, { method: 'PUT' })
  expect(response.status).toBe(405)
  expect(response.headers.get('allow')).toBe(allowed)
  expect(response.body).toBeNull()
  expect(asked).toHaveLength(0)
})

test('the CV comes from its repository, or from the copy of the site', async () => {
  const cv = await call('/cv/en')

  expect(cv.status).toBe(200)
  expect(cv.headers.get('content-type')).toBe('application/pdf')
  expect(new Uint8Array(await cv.arrayBuffer())).toEqual(new TextEncoder().encode('%PDF'))
  expect(cv.headers.get('content-disposition')!).toMatch(/Marco-DAntonio-CV-en\.pdf/)
  cvExists = false
  const fallback = await call('/cv/it')
  expect(fallback.status).toBe(302)
  expect(fallback.headers.get('location')).toBe('/MarcoDAntonioCV.pdf')
})

test('a HEAD request still gets the local CV redirect when the upstream is offline', async () => {
  const offline = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'))
  onTestFinished(() => offline.mockRestore())

  const response = await call('/cv/it', { method: 'HEAD' })
  expect(response.status).toBe(302)
  expect(response.headers.get('location')).toBe('/MarcoDAntonioCV.pdf')
  expect(response.body).toBeNull()
})

test('the forms work on each address of the site', async () => {
  for (const host of ['marcodantonio.it', 'www.marcodantonio.it', 'marcodantonio.com', 'www.marcodantonio.com']) {
    const body = form({ senderEmail: 'a@b.it', message: 'Hi' })
    const request = new Request(`https://${host}/api/contact`, {
      method: 'POST',
      body,
      headers: { origin: `https://${host}`, 'cf-connecting-ip': `10.0.1.${++visitor}` },
    })
    sent = request
    const response = (await answer(request, env))!

    expect(response.status, host).toBe(200)
    expect(await response.json(), host).toStrictEqual({})
  }
})

test.each(['/api/contact', '/api/personai', '/api/scores'])('%s refuses a write that names no origin', async (path) => {
  const response = await answer(new Request('https://marcodantonio.it' + path, { method: 'POST' }), env)
  expect(response?.status).toBe(403)
  expect(await response?.json()).toMatchObject({ code: 'wrong_origin' })
})

test('the contact form sends a safe message, and says what went wrong', async () => {
  const send = (fields: Record<string, string>, headers = {}) =>
    call('/api/contact', { method: 'POST', body: form(fields), headers })
  const good = { senderEmail: 'a@b.it', message: '<b>Hi</b>\nMarco' }

  expect(await (await send(good)).json()).toStrictEqual({})
  const mail = sendMail.mock.calls[0]![0].html

  expect(mail).toMatch(/&lt;b&gt;Hi&lt;\/b&gt;<br>Marco/)
  const invalid = await send({ ...good, senderEmail: 'a' })
  expect(invalid.status).toBe(400)
  expect(await invalid.json()).toStrictEqual({
    code: 'validation_error',
    message: expect.stringMatching(/\S/u),
  })
  const untrusted = await send(good, { origin: 'https://other.example' })
  expect(untrusted.status).toBe(403)
  expect(await untrusted.json()).toStrictEqual({
    code: 'wrong_origin',
    message: expect.stringMatching(/\S/u),
  })
  expect(sendMail).toHaveBeenCalledOnce()
  sendMail.mockRejectedValueOnce(new Error('E_VALIDATION_ERROR'))
  expect(await (await send(good)).json()).toStrictEqual({
    code: 'internal_error',
    message: expect.stringMatching(/\S/u),
  })
  checkPasses = false
  expect(await (await send(good)).json()).toStrictEqual({
    code: 'invalid_turnstile',
    message: expect.stringMatching(/\S/u),
  })
})

test('Turnstile refuses an error status even if the body contains a success flag', async () => {
  const transport = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ success: true }, { status: 503 }))
  onTestFinished(() => transport.mockRestore())
  const body = form({ senderEmail: 'contact@example.test', message: 'Hello' })
  const response = await call('/api/contact', { method: 'POST', body })

  expect(response.status).toBe(503)
  expect(await response.json()).toStrictEqual({
    code: 'service_unavailable',
    message: expect.stringMatching(/\S/u),
  })
  expect(transport).toHaveBeenCalledTimes(1)
})

const contact = { senderEmail: "o'brien@example.test", message: '<b>"Hi"</b> & you\r\nNext\rLast' }

test('a malformed form or an empty challenge fails before contacting the providers', async () => {
  for (const body of ['unreadable', form({ ...contact, 'cf-turnstile-response': '   ' })]) {
    const response = await call('/api/contact', { method: 'POST', body })
    expect(response.status).toBe(403)
    expect(await response.json()).toStrictEqual({
      code: 'invalid_turnstile',
      message: expect.stringMatching(/\S/u),
    })
  }

  expect(asked).toHaveLength(0)
})

test.each([
  ['non-boolean success', () => Response.json({ success: 'true' })],
  ['empty result', () => Response.json(null)],
  ['invalid JSON', () => new Response('{')],
  ['timeout', () => Promise.reject(new DOMException('offline', 'TimeoutError'))],
] as const)('Turnstile blocks delivery without a retry on %s', async (_reason, verify) => {
  const transport = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => verify())
  onTestFinished(() => transport.mockRestore())

  const response = await call('/api/contact', { method: 'POST', body: form(contact) })
  expect(response.status).toBe(503)
  expect(await response.json()).toStrictEqual({
    code: 'service_unavailable',
    message: expect.stringMatching(/\S/u),
  })
  expect(transport).toHaveBeenCalledTimes(1)
})

test('the fourth contact attempt is rate limited before any provider call', async () => {
  const headers = { 'cf-connecting-ip': '192.0.2.21' }
  const send = () => call('/api/contact', { method: 'POST', body: form(contact), headers })

  for (let i = 0; i < 3; i++) {
    expect((await send()).status).toBe(200)
  }

  const limited = await send()
  expect(limited.status).toBe(429)
  expect(await limited.json()).toStrictEqual({ code: 'rate_limited', message: expect.stringMatching(/\S/u) })
  expect(asked).toHaveLength(3)
  expect(sendMail).toHaveBeenCalledTimes(3)
})

test('the contact quota blocks both denied requests and binding errors before Turnstile', async () => {
  const headers = { 'cf-connecting-ip': '192.0.2.28' }
  const submit = () => call('/api/contact', { method: 'POST', body: form(contact), headers })
  const malformed = { success: true }
  Reflect.set(malformed, 'success', 'true')
  contactLimit
    .mockResolvedValueOnce({ success: false })
    .mockRejectedValueOnce(new Error('unavailable'))
    .mockResolvedValueOnce(malformed)

  const denied = await submit()
  expect(denied.status).toBe(429)
  expect(denied.headers.get('retry-after')).toBe('60')
  const unavailable = await submit()
  expect(unavailable.status).toBe(503)
  expect(unavailable.headers.has('retry-after')).toBe(false)
  expect((await submit()).status).toBe(503)
  expect(contactLimit).toHaveBeenCalledWith({ key: 'contact:192.0.2.28' })
  expect(asked).toHaveLength(0)
  expect(sendMail).not.toHaveBeenCalled()
})

test('the chat reports a Turnstile outage as unavailable and never asks the model', async () => {
  const transport = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 503 }))
  onTestFinished(() => transport.mockRestore())
  const response = await post('/api/personai', question)
  expect(response.status).toBe(503)
  expect(await response.json()).toMatchObject({ code: 'service_unavailable' })
  expect(transport).toHaveBeenCalledOnce()
  expect(runModel).not.toHaveBeenCalled()
})

test('contact sends a single native message with a fixed sender and recipient', async () => {
  const transport = vi.spyOn(globalThis, 'fetch')
  onTestFinished(() => transport.mockRestore())
  const response = await call('/api/contact', { method: 'POST', body: form(contact) })

  expect(response.status).toBe(200)
  expect(await response.json()).toStrictEqual({})
  expect(transport).toHaveBeenCalledOnce()
  expect(transport.mock.calls[0]![0]).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
  expect(transport.mock.calls[0]![1]?.redirect).toBe('error')
  expect(transport.mock.calls[0]![1]?.signal).toBeInstanceOf(AbortSignal)
  expect(sendMail).toHaveBeenCalledExactlyOnceWith({
    from: { name: 'Portfolio Contact', email: 'contact@marcodantonio.it' },
    to: siteProfile.email,
    subject: `New message from ${contact.senderEmail}`,
    replyTo: contact.senderEmail,
    text: `From: ${contact.senderEmail}\n\n${contact.message}`,
    html: expect.stringMatching(
      /o&#39;brien@example\.test[\s\S]*&lt;b&gt;&quot;Hi&quot;&lt;\/b&gt; &amp; you<br>Next<br>Last/
    ),
  })
})

// Pull one chunk at a time so workerd cannot buffer the whole reply before cancellation.
function mailStream(...chunks: Uint8Array[]) {
  const cancel = vi.fn()
  const stream = new ReadableStream(
    {
      pull(controller) {
        const chunk = chunks.shift()

        if (chunk) {
          controller.enqueue(chunk)
        } else {
          controller.close()
        }
      },
      cancel,
    },
    { highWaterMark: 0 }
  )

  return { stream, cancel }
}

test('the inbox accepts a split UTF-8 acknowledgment at the 16 KiB byte limit', async () => {
  const bytes = new Uint8Array(16 * 1024).fill(32)
  bytes.set(new TextEncoder().encode('{"id":"é"}'))
  const split = bytes.indexOf(0xc3) + 1
  const { stream } = mailStream(bytes.slice(0, split), bytes.slice(split))
  await expect(readMailReceipt(new Response(stream))).resolves.toEqual({ id: 'é' })
})

test('the inbox stops reading when the combined chunks exceed 16 KiB', async () => {
  const first = new TextEncoder().encode('{"status":"simulated"}'.padEnd(16 * 1024))
  const { stream, cancel } = mailStream(first, new Uint8Array([32]))
  await expect(readMailReceipt(new Response(stream))).resolves.toBeNull()
  expect(cancel).toHaveBeenCalledOnce()
})

test('the inbox cancels rejected responses without trusting their body', async () => {
  const { stream, cancel } = mailStream(new TextEncoder().encode('{"status":"simulated"}'))
  await expect(readMailReceipt(new Response(stream, { status: 503 }))).resolves.toBeNull()
  expect(cancel).toHaveBeenCalledOnce()
})

test.each([
  ['missing ID', (): unknown => ({})],
  ['foreign receipt', () => ({ id: 'ignored' })],
  ['blank ID', () => ({ messageId: '  ' })],
  ['non-string ID', () => ({ messageId: 1 })],
  ['null', (): null => null],
  [
    'timeout',
    () => {
      throw new DOMException(contact.message, 'TimeoutError')
    },
  ],
] as const)('contact reports uncertain delivery without retrying on %s', async (_reason, deliver) => {
  const errors = vi.spyOn(console, 'error')
  onTestFinished(() => errors.mockRestore())
  sendMail.mockImplementationOnce(async () => deliver())
  const response = await call('/api/contact', { method: 'POST', body: form(contact) })

  expect(response.status).toBe(502)
  expect(await response.json()).toStrictEqual({
    code: 'delivery_unconfirmed',
    message: expect.stringMatching(/\S/u),
  })
  expect(asked).toHaveLength(1)
  expect(sendMail).toHaveBeenCalledOnce()
  expect(errors.mock.calls).toHaveLength(1)
  expect(matchesErrorLog(errors.mock.calls[0]!, 'contact: delivery failed')).toBe(true)
})

test('a hosted request cannot opt into the development inbox or fall back to a real send', async () => {
  const bindings = { ...env }
  Object.assign(bindings, { MAIL_INBOX_DEV: '1', SMTP_RELAY_URL: 'http://127.0.0.1:8027/send-email' })
  const request = new Request(`${ORIGIN}/api/contact`, {
    method: 'POST',
    headers: { origin: ORIGIN, host: 'marcodantonio.it', 'cf-connecting-ip': `10.0.0.${++visitor}` },
    body: form(contact),
  })
  expect((await answer(request, bindings))?.status).toBe(502)
  expect(asked).toHaveLength(1)
  expect(sendMail).not.toHaveBeenCalled()
})

test('contact ignores obsolete sender overrides', async () => {
  const bindings = { ...env }
  Object.assign(bindings, { CONTACT_FROM_EMAIL: 'foreign@example.test' })
  const request = new Request(`${ORIGIN}/api/contact`, {
    method: 'POST',
    headers: { origin: ORIGIN, host: 'marcodantonio.it', 'cf-connecting-ip': `10.0.0.${++visitor}` },
    body: form(contact),
  })
  const response = await answer(request, bindings)
  expect(response?.status).toBe(200)
  expect(sendMail).toHaveBeenCalledWith(
    expect.objectContaining({
      from: { name: 'Portfolio Contact', email: 'contact@marcodantonio.it' },
    })
  )
})

const question = { question: 'Java?', lang: 'en', turnstileToken: 'token' }

test('chat and contact keep separate limits and reset on their own schedules', async () => {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(0)
  onTestFinished(() => clock.mockRestore())
  const headers = { 'cf-connecting-ip': '192.0.2.77' }
  const ask = () => post('/api/personai', question, headers)
  const send = () => call('/api/contact', { headers, method: 'POST', body: form(contact) })

  for (let i = 0; i < 3; i++) {
    expect((await ask()).status).toBe(200)
  }

  for (let i = 0; i < 3; i++) {
    expect((await send()).status).toBe(200)
  }

  for (let i = 3; i < 8; i++) {
    expect((await ask()).status).toBe(200)
  }

  const limited = await send()
  expect(limited.status).toBe(429)
  expect(limited.headers.get('retry-after')).toBe('900')
  const blocked = await ask()
  expect(blocked.status).toBe(429)
  expect(blocked.headers.get('retry-after')).toBe('300')
  clock.mockReturnValue(5 * 60_000)
  expect((await ask()).status).toBe(200)
  const remaining = await send()
  expect(remaining.status).toBe(429)
  expect(remaining.headers.get('retry-after')).toBe('600')
  clock.mockReturnValue(15 * 60_000)
  expect((await send()).status).toBe(200)
})

test.each(['{', '', 'null', '[]', '"text"'])('invalid chat request %# fails before verification', async (body) => {
  const response = await call('/api/personai', { method: 'POST', body })
  expect(response.status).toBe(400)
  expect(await response.json()).toStrictEqual({
    code: 'validation_error',
    message: expect.stringMatching(/\S/u),
  })
  expect(asked).toHaveLength(0)
  expect(runModel).not.toHaveBeenCalled()
})

test.each([
  ['blank structured answer', { response: { answer: '   ' } }],
  ['empty structured answer', '{"answer":""}'],
  ['wrong answer type', '{"answer":123}'],
  ['missing answer', '{"unexpected":"diagnostic"}'],
  ['missing response', null],
  ['unsupported envelope', { error: 'provider diagnostic' }],
  ['non-text output', { output: [{ content: { internal: true } }] }],
  ['numeric output', 123],
  ['invalid block', { output: [null] }],
  ['primitive block', { output: ['diagnostic'] }],
  ['truncated empty answer', '{"answer":"   '],
  ['truncated envelope', '{"answer":'],
  ['blank text', '   '],
  ['only formatting', '** **'],
] as const)('the chat returns a generic error for %s', async (_label, result) => {
  runModel.mockResolvedValueOnce(result)
  const response = await post('/api/personai', question)
  expect(response.status).toBe(500)
  expect(await response.json()).toStrictEqual({
    code: 'internal_error',
    message: expect.stringMatching(/\S/u),
  })
  expect(runModel).toHaveBeenCalledOnce()
})

test.each(['null', '', ORIGIN + '/', ORIGIN + ', ' + ORIGIN, ORIGIN + ':443'])(
  'the chat never replaces explicit Origin %j with a trusted Referer',
  async (origin) => {
    const response = await post('/api/personai', question, { origin, referer: ORIGIN + '/en' })
    expect(response.status).toBe(403)
    expect(asked).toHaveLength(0)
    expect(runModel).not.toHaveBeenCalled()
  }
)

test('the chat answers in plain text, and never reads a phone number', async () => {
  const ask = (headers = {}) => post('/api/personai', question, headers)
  const reply = await ask()
  expect(reply.status).toBe(200)
  expect(await reply.json()).toMatchObject({ answer: 'Marco knows Java.', provider: 'workers-ai' })
  expect(JSON.stringify(runModel.mock.calls).includes('+39')).toBe(false)
  expect(JSON.stringify(runModel.mock.calls).includes('respond in English')).toBe(true)

  const same = { 'cf-connecting-ip': '10.9.9.9' }

  for (let i = 0; i < 8; i++) {
    await ask(same)
  }

  const limited = await ask(same)
  expect(limited.status).toBe(429)
  expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
  expect(await limited.json()).toEqual({ code: 'rate_limited', message: expect.stringMatching(/\S/u) })
  expect(runModel).toHaveBeenCalledTimes(9)
})

test.each([
  ['untrusted origin', {}, { origin: 'https://other.example' }, 403, 'wrong_origin'],
  ['missing proof', { turnstileToken: null }, {}, 403, 'invalid_turnstile'],
  ['empty question', { question: ' ' }, {}, 400, 'validation_error'],
  ['long question', { question: 'a'.repeat(501) }, {}, 400, 'validation_error'],
] as const)('the chat rejects %s before asking the model', async (_label, fields, headers, status, error) => {
  const response = await post('/api/personai', { ...question, ...fields }, headers)
  expect(response.status).toBe(status)
  expect(await response.json()).toStrictEqual({ code: error, message: expect.stringMatching(/\S/u) })
  expect(runModel).not.toHaveBeenCalled()
})

test.each([
  ['plain text', '  **Java**  ', 'Java'],
  ['numeric text', '  2026  ', '2026'],
  ['multiline truncated text', '{"answer":"Java\nSQL\tand Type', 'Java\nSQL\tand Type'],
  ['truncated after an escaped quote', '{"answer":"Java\\n\\"SQL\\"', 'Java\n"SQL"'],
  ['missing closing brace', '{"answer":"Java \\"SQL\\""', 'Java "SQL"'],
  ['literal backslash and a truncated Unicode escape', '{"answer":"C:\\\\new\\u00e8\\u00', 'C:\\newè'],
  ['structured answer', { response: { answer: '  Java  ' } }, 'Java'],
  ['chat choices', { choices: [{ message: { content: '* Java' } }] }, '- Java'],
  ['content blocks', { output: [{ content: 'Java' }, {}, { content: 'SQL' }] }, 'Java\n\nSQL'],
  ['truncated JSON', '{"answer":"Java\\n\\"SQL\\" and Type', 'Java\n"SQL" and Type'],
] as const)('the chat extracts a readable answer from %s', async (_format, result, answer) => {
  runModel.mockResolvedValueOnce(result)
  const response = await post('/api/personai', { ...question, lang: 'unknown' })
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ answer })
  expect(JSON.stringify(runModel.mock.calls).includes('respond in Italian')).toBe(true)
})

test('missing model output is not converted into the word null', () => {
  expect(readWorkersAIResponse(null)).toBe('')
})

test('a provider exception returns a generic chat error', async () => {
  runModel.mockRejectedValueOnce(new Error('offline'))
  const response = await post('/api/personai', question)
  expect(response.status).toBe(500)
  expect(await response.json()).toStrictEqual({
    code: 'internal_error',
    message: expect.stringMatching(/\S/u),
  })
  expect(runModel).toHaveBeenCalledOnce()
})

const batch = { page: '/it', language: 'it', theme: 'dark', source: '', events: [{ kind: 'open', name: '/it' }] }
const score = { game: 'dance', name: 'ABC', value: 10 }

test('the statistics need a yes, keep the codes of the visitor, and go away on request', async () => {
  const body = { ...batch, source: 'cv?to=reader@example.test' }
  const count = async () => (await env.DB.prepare('SELECT count(*) AS n FROM visit_events').first<{ n: number }>())!.n

  expect((await post('/api/visits', body)).status).toBe(403)
  expect((await post('/api/visits', body, { cookie: 'consent=yes; consent=no' })).status).toBe(403)
  expect((await post('/api/visits', body, { cookie: 'consent=no; consent=yes' })).status).toBe(403)
  const saved = await post('/api/visits', body, { cookie: 'consent=yes' })
  const cookies = saved.headers.getSetCookie()

  expect(saved.status).toBe(204)
  expect(cookies.map((cookie) => cookie.split('=')[0])).toStrictEqual(['__Host-visitor', '__Host-visit'])
  expect(cookies.every((cookie) => cookie.includes('HttpOnly; Secure; SameSite=Strict'))).toBeTruthy()
  expect(cookies[0]).toContain('Max-Age=15552000')
  expect(cookies[1]).toContain('Max-Age=1800')
  expect(await count()).toBe(1)
  expect(await env.DB.prepare('SELECT source FROM visit_events').first('source')).toBe('other')

  const known = cookies.map((cookie) => cookie.split(';')[0]).join('; ')
  const again = await post('/api/visits', body, { cookie: `consent=yes; ${known}` })

  expect(again.headers.getSetCookie()).toEqual([cookies[1]])
  expect(await count()).toBe(2)
  const forgotten = await call('/api/visits', { method: 'DELETE', headers: { cookie: known } })
  expect(forgotten.status).toBe(204)
  expect(forgotten.headers.getSetCookie()).toEqual(
    expect.arrayContaining([
      expect.stringContaining('__Host-visitor=; Path=/; Max-Age=0'),
      expect.stringContaining('__Host-visit=; Path=/; Max-Age=0'),
    ])
  )
  expect(await count()).toBe(0)
})

test('click targets discard private URL data before storage', async () => {
  const links = [
    ['/profile?email=reader@example.test', 'other'],
    ['/cv/en?source=private#reader', '/cv/en'],
    ['/it/privacy#reader', '/it/privacy'],
    ['https://github.com/marcodantonio?ref=private', 'https://github.com/marcodantonio'],
    ['https://reader:pass@example.test/account', 'other'],
    ['//example.test/reader', 'other'],
    ['mailto:reader@example.test?subject=private', 'mailto'],
    ['blob:https://example.test/unique-id', 'blob'],
    ['data:text/plain,private', 'other'],
    ['#reader', 'other'],
    ['#contact', '#contact'],
    ['/en#projects', '/en#projects'],
    ['/#experience', '/#experience'],
    ['Send message', 'Send message'],
    ['What are his skills?', 'What are his skills?'],
    ['3D scene', '3D scene'],
    ['reader%40example.test', 'other'],
    ['play\0private', 'other'],
  ]
  const events = links.map(([name]) => ({ kind: 'click', name, place: 'projects: AI agents' }))
  events.push({ kind: 'click', name: 'play', place: '/?email=reader@example.test' })
  const headers = { cookie: 'consent=yes; __Host-visitor=00000000-0000-4000-8000-000000000001' }
  const response = await post('/api/visits', { ...batch, events }, headers)
  expect(response.status).toBe(204)
  const { results } = await env.DB.prepare(
    "SELECT name, place FROM visit_events WHERE visitor = '00000000-0000-4000-8000-000000000001' ORDER BY rowid"
  ).all()
  expect(results).toEqual([
    ...links.map(([, name]) => ({ name, place: 'projects: AI agents' })),
    { name: 'play', place: 'other' },
  ])
  const report = await env.DB.prepare(reportSql.split(';')[3]).all()
  expect(report.results).toContainEqual({
    clicked: 'other',
    place: 'projects: AI agents',
    clicks: links.filter(([, target]) => target === 'other').length,
    visits: 1,
  })
  expect(report.results).toContainEqual({ clicked: 'play', place: 'other', clicks: 1, visits: 1 })
  expect((await call('/api/visits', { method: 'DELETE', headers })).status).toBe(204)
})

test('views and opens store public categories even if the client submits raw URLs', async () => {
  const headers = { cookie: 'consent=yes; __Host-visitor=00000000-0000-4000-8000-000000000002' }
  const events = [
    { kind: 'open', name: '/en?email=private' },
    { kind: 'view', name: 'projects: Vision', seconds: 4 },
    { kind: 'view', name: 'projects: Vision#private', seconds: 5 },
    { kind: 'view', name: '/en/privacy?private#reader', seconds: 6 },
    { kind: 'view', name: 'https://reader:private@example.test/account', seconds: 7 },
    { kind: 'view', name: '/en\0private', seconds: 1 },
    { kind: 'view', name: 'home', seconds: 3 },
    { kind: 'open', name: '/private#reader' },
  ]
  const response = await post('/api/visits', { ...batch, page: '/en/explore?ref=private', events }, headers)
  expect(response.status).toBe(204)
  const saved = await env.DB.prepare(
    "SELECT name, place, page FROM visit_events WHERE visitor = '00000000-0000-4000-8000-000000000002' ORDER BY rowid"
  ).all()
  const report = await env.DB.prepare(reportSql.split(';')[2]).all()
  expect((await call('/api/visits', { method: 'DELETE', headers })).status).toBe(204)
  expect(saved.results).toEqual([
    { name: '/en', place: '', page: '/en/explore' },
    ...['projects: Vision', 'projects: Vision', '/en/privacy', 'other', 'other', 'home', 'other'].map((name) => ({
      name,
      place: '',
      page: '/en/explore',
    })),
  ])
  expect(report.results).toEqual([
    { seen: 'projects: Vision', visits: 1, seconds_each: 9 },
    { seen: 'other', visits: 1, seconds_each: 8 },
    { seen: '/en/privacy', visits: 1, seconds_each: 6 },
    { seen: 'home', visits: 1, seconds_each: 3 },
  ])
})

test('opening statistics keep country codes but never store free-form header values', async () => {
  const headers = { cookie: 'consent=yes; __Host-visitor=00000000-0000-4000-8000-000000000003' }
  const codes = ['', 'IT', 'T1', 'XX', 'IT?email=private', 'private#reader']

  for (const code of codes) {
    const saved = await post('/api/visits', batch, { ...headers, 'cf-ipcountry': code })
    expect(saved.status).toBe(204)
  }

  const { results } = await env.DB.prepare(
    "SELECT country FROM visit_events WHERE visitor = '00000000-0000-4000-8000-000000000003' ORDER BY rowid"
  ).all()
  expect((await call('/api/visits', { method: 'DELETE', headers })).status).toBe(204)
  expect(results.map(({ country }) => country)).toEqual(['', 'IT', 'T1', 'XX', 'other', 'other'])
})

test('revoking consent without a visitor ID clears the cookies without touching the database', async () => {
  const prepare = vi.spyOn(env.DB, 'prepare')
  onTestFinished(() => prepare.mockRestore())
  const response = await call('/api/visits', { method: 'DELETE', headers: { cookie: 'consent=no; visit=session' } })
  expect(response.status).toBe(204)
  expect(response.headers.getSetCookie().map((cookie) => cookie.split(';')[0])).toEqual(
    expect.arrayContaining(['__Host-visitor=', '__Host-visit='])
  )
  expect(prepare).not.toHaveBeenCalled()
})

test.each([
  ['POST', '/api/visits', batch],
  ['DELETE', '/api/visits', undefined],
  ['POST', '/api/scores', score],
] as const)('refuses cross-site %s %s even with consent', async (method, path, body) => {
  const headers = {
    origin: 'https://other.example',
    cookie: 'consent=yes; __Host-visitor=00000000-0000-4000-8000-000000000004',
  }
  const response = await call(path, { method, headers, body: JSON.stringify(body) })
  expect(response.status).toBe(403)
  expect(response.headers.getSetCookie()).toEqual([])
})

test.each([
  ['POST', '/api/visits', batch],
  ['DELETE', '/api/visits', undefined],
  ['POST', '/api/scores', score],
  ['GET', '/api/scores?game=dance', undefined],
] as const)('D1 failure on %s %s returns 503 and preserves cookies for a retry', async (method, path, body) => {
  const offline = new Error('D1 offline')
  const operation =
    method === 'POST'
      ? vi.spyOn(env.DB, 'batch').mockRejectedValueOnce(offline)
      : vi.spyOn(env.DB, 'prepare').mockImplementationOnce(() => {
          throw offline
        })
  onTestFinished(() => operation.mockRestore())

  const headers = { cookie: 'consent=yes; __Host-visitor=00000000-0000-4000-8000-000000000004' }
  const response = await call(path, { method, headers, body: JSON.stringify(body) })
  expect(response.status).toBe(503)
  expect(operation).toHaveBeenCalledOnce()
  expect(await response.json()).toMatchObject({ code: 'service_unavailable' })
  expect(response.headers.getSetCookie()).toEqual([])
})

test('invalid scores still count towards the rate limit', async () => {
  const headers = { cookie: 'consent=yes', 'cf-connecting-ip': '192.0.2.44' }

  for (let i = 0; i < 12; i++) {
    expect((await post('/api/scores', {}, headers)).status).toBe(400)
  }

  const response = await post('/api/scores', {}, headers)
  expect(response.status).toBe(429)
  expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0)
  expect(await response.json()).toMatchObject({ code: 'rate_limited' })
  expect(response.headers.getSetCookie()).toEqual([])
})

test('readiness reads the database', async () => {
  expect((await call('/api/health/ready')).status).toBe(200)
})

test('the scheduled cleanup expires old events without a new visit', async () => {
  const cutoff = Date.now() - 365 * 86400000

  for (const at of [cutoff - 1, cutoff]) {
    await env.DB.prepare(
      "INSERT INTO visit_events (at, visitor, visit, kind, name, place, seconds, page, language, theme, device, country, source) VALUES (?, 'guest', 'session', 'open', 'home', '', 0, '/', 'it', 'light', 'desktop', 'IT', 'other')"
    )
      .bind(at)
      .run()
  }

  await worker.scheduled(createScheduledController({ scheduledTime: cutoff + 365 * 86400000 }), env)
  expect((await env.DB.prepare('SELECT at FROM visit_events').all()).results).toEqual([{ at: cutoff }])
})

test('a visit expires after a year and revoking consent only erases that visitor from the report', async () => {
  const [old, first, second] = [5, 6, 7].map((digit) => '00000000-0000-4000-8000-00000000000' + digit)
  const record = (visitor: string, source: string) =>
    post('/api/visits', { ...batch, source }, { cookie: `consent=yes; __Host-visitor=${visitor}` })
  const forget = (visitor: string) =>
    call('/api/visits', { method: 'DELETE', headers: { cookie: `__Host-visitor=${visitor}` } })
  const sources = async () => {
    const { results } = await env.DB.prepare(reportSql.split(';')[1]).all<{ came_from: string }>()

    return results.map((row) => row.came_from).sort()
  }

  expect((await record(old!, 'newsletter')).status).toBe(204)
  await env.DB.prepare('UPDATE visit_events SET at = ? WHERE visitor = ?')
    .bind(Date.now() - 366 * 86_400_000, old)
    .run()
  expect((await record(first!, 'cv?email=reader@example.test')).status).toBe(204)
  expect((await record(second!, ' LinkedIn ')).status).toBe(204)
  expect(await env.DB.prepare('SELECT count(*) AS n FROM visit_events WHERE visitor = ?').bind(old).first('n')).toBe(0)
  expect(await sources()).toEqual(['linkedin', 'other'])

  expect((await forget(first!)).status).toBe(204)
  expect(await sources()).toEqual(['linkedin'])
  expect((await forget(second!)).status).toBe(204)
  expect(await sources()).toEqual([])
})

test('the scores keep the best results first, and refuse an impossible one', async () => {
  const save = (name: string, value: number) => post('/api/scores', { game: 'race', name, value })

  expect((await save('AAA', 90_000)).status).toBe(204)
  expect((await save('BBB', 80_000)).status).toBe(204)
  expect((await save('CCC', 1)).status).toBe(400)
  const ranking = await call('/api/scores?game=race')
  expect(ranking.status).toBe(200)
  expect(ranking.headers.get('cache-control')).toBe('no-store')
  expect(await ranking.json()).toStrictEqual({
    scores: [
      { name: 'BBB', value: 80_000 },
      { name: 'AAA', value: 90_000 },
    ],
  })
  expect((await call('/api/scores?game=chess')).status).toBe(400)
})

test('the live connection of the map needs a WebSocket from this site', async () => {
  expect((await call('/api/crowd')).status).toBe(426)
  expect(
    (await call('/api/crowd', { headers: { upgrade: 'websocket', origin: 'https://other.example' } })).status
  ).toBe(403)
})

function accept(response: Response) {
  expect(response.status).toBe(101)
  const socket = response.webSocket

  if (!socket) {
    throw new Error('Missing map WebSocket')
  }

  socket.accept()
  onTestFinished(() => socket.close())

  return socket
}

async function nextMessage(socket: WebSocket) {
  const text = await new Promise<string>((resolve) => {
    socket.addEventListener('message', (event) => resolve(String(event.data)), { once: true })
  })

  return JSON.parse(text)
}

async function joinRoom(room: DurableObjectStub) {
  return accept(await room.fetch(`${ORIGIN}/api/crowd`, { headers: { upgrade: 'websocket' } }))
}

test('the map broadcasts steps, replays the last position and announces a departure', async () => {
  const room = env.CROWD.getByName('test-steps')
  const walker = await joinRoom(room)
  const watcher = await joinRoom(room)
  const step = [10, 0, 20, 1, 0, 1]
  const update = nextMessage(watcher)
  walker.send('invalid')
  walker.send(JSON.stringify(step))
  const news = await update
  expect(news).toEqual([expect.any(String), step])

  const newcomer = await joinRoom(room)
  expect(await nextMessage(newcomer)).toEqual(news)
  const departure = nextMessage(watcher)
  walker.close()
  expect(await departure).toEqual([news[0], null])
})

test('the map ignores rapid updates, evicts silent visitors and frees failed sockets', async () => {
  const room = env.CROWD.getByName('test-expiry')
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1000)
  onTestFinished(() => clock.mockRestore())
  const silent = await joinRoom(room)
  await runInDurableObject<Crowd, void>(room, (crowd, state) => {
    const [socket] = state.getWebSockets()
    const step = [10, 0, 20, 1, 0, 1]
    crowd.webSocketMessage(socket, JSON.stringify(step))
    crowd.webSocketMessage(socket, '[20,0,20,1,0,1]')
    expect(socket.deserializeAttachment()).toMatchObject({ step })
  })

  const closed = new Promise((resolve) => silent.addEventListener('close', resolve, { once: true }))
  clock.mockReturnValue(1000 + PACE.gone)
  const replacement = await joinRoom(room)
  await closed
  const failed = new Promise((resolve) => replacement.addEventListener('close', resolve, { once: true }))
  await runInDurableObject<Crowd, void>(room, (crowd, state) => {
    const [socket] = state.getWebSockets()
    crowd.webSocketError(socket)
  })
  await failed
  expect(replacement.readyState).toBe(WebSocket.CLOSED)
})

test('the live map distinguishes full capacity from too many connection attempts', async () => {
  const headers = { upgrade: 'websocket', 'cf-connecting-ip': '192.0.2.45' }
  const join = () => call('/api/crowd', { headers })

  for (let i = 0; i < MOST; i++) {
    accept(await join())
  }

  for (let i = MOST; i < 20; i++) {
    expect((await join()).status).toBe(503)
  }

  const limited = await join()
  expect(limited.status).toBe(429)
  expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
  expect(await limited.json()).toMatchObject({ code: 'rate_limited' })
})

test('the Worker accepts a request that rejects provider redirects', () => {
  const request = new Request('https://provider.example/verify', { method: 'POST', redirect: 'error' })

  expect(request.redirect).toBe('error')
})

test('returns public liveness without reflecting request data', async () => {
  const response = await call('/api/health?token=hidden')
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(await response.json()).toStrictEqual({ ok: true, timestamp: expect.any(String) })
})

test('contact claims one delivery across concurrent requests and binds the ID to the draft', async () => {
  const submissionId = crypto.randomUUID()
  const submit = (message = contact.message) =>
    call('/api/contact', { method: 'POST', body: form({ ...contact, submissionId, message }) })
  const results = await Promise.all([submit(), submit()])
  expect(results.map((response) => response.status)).toContain(200)
  expect(await (await submit()).json()).toEqual({})
  expect((await submit('Different')).status).toBe(400)
  expect(sendMail).toHaveBeenCalledOnce()
})

test('only a definite rejection releases a contact claim', async () => {
  const submissionId = crypto.randomUUID()
  const submit = () => call('/api/contact', { method: 'POST', body: form({ ...contact, submissionId }) })
  sendMail.mockRejectedValueOnce(new Error('E_VALIDATION_ERROR')).mockResolvedValueOnce({})
  expect(await (await submit()).json()).toEqual({
    code: 'internal_error',
    message: expect.stringMatching(/\S/u),
  })
  expect(await (await submit()).json()).toEqual({
    code: 'delivery_unconfirmed',
    message: expect.stringMatching(/\S/u),
  })
  expect(await (await submit()).json()).toEqual({
    code: 'delivery_unconfirmed',
    message: expect.stringMatching(/\S/u),
  })
  expect(sendMail).toHaveBeenCalledTimes(2)
})
