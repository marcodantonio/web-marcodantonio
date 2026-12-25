import { env as local } from 'cloudflare:workers'
import { expect, afterAll, beforeAll, beforeEach, test } from 'vitest'
import events from '../migrations/0001_events.sql?raw'
import scores from '../migrations/0002_scores.sql?raw'
import { answer } from '../worker/api'

const ORIGIN = 'https://marcodantonio.it'
const realFetch = globalThis.fetch
/** What the server asked from other services. */
let asked: { host: string; body: string }[] = []
let checkPasses = true
let cvExists = true
let mailStatus = 200
let prompts: unknown[] = []
let visitor = 0

const env = {
  ...local,
  RESEND_API_KEY: 're_test',
  AI: {
    run: async (_model: string, input: unknown) => (
      prompts.push(input),
      { response: '{"answer":"**Marco** knows Java."}' }
    ),
  },
} as unknown as Env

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
  const response = await answer(request, env)

  if (!response) throw new Error(`${path} has no answer`)

  return response
}

const post = (path: string, body: unknown, headers = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(body), headers })

function form(fields: Record<string, string>) {
  const body = new FormData()

  Object.entries({ 'cf-turnstile-response': 'token', ...fields }).forEach(([name, value]) => body.set(name, value))

  return body
}

beforeAll(async () => {
  for (const statement of `${events};${scores}`
    .replace(/--.*$/gm, '')
    .split(';')
    .filter((part) => part.trim())) {
    await env.VISITS.prepare(statement).run()
  }

  globalThis.fetch = async (input, init) => {
    const request = new Request(input as RequestInfo, init)
    const { host } = new URL(request.url)

    asked.push({ host, body: await request.text() })

    if (host === 'challenges.cloudflare.com') {
      return Response.json({ success: checkPasses })
    }

    return host === 'api.resend.com'
      ? Response.json(mailStatus === 200 ? { id: '1' } : { name: 'validation_error', message: 'refused' }, {
          status: mailStatus,
        })
      : new Response(cvExists ? '%PDF' : null, { status: cvExists ? 200 : 404 })
  }
})

afterAll(() => {
  globalThis.fetch = realFetch
})

beforeEach(() => {
  ;[asked, prompts, checkPasses, cvExists, mailStatus] = [[], [], true, true, 200]
})

test('the first page sends a visitor who prefers English to the English page, and keeps the source of the visit', async () => {
  const home = (headers: Record<string, string>) => answer(new Request(`${ORIGIN}/?utm_source=cv`, { headers }), env)
  const moved = await home({ 'accept-language': 'en-US,en;q=0.9' })

  expect(moved?.status).toBe(307)
  expect(moved?.headers.get('location')).toBe('/en?utm_source=cv')
  expect(await home({ 'accept-language': 'it-IT' })).toBe(null)
  expect(await home({ 'accept-language': 'en-US', cookie: 'a=1; lang=it' })).toBe(null)
})

test('other addresses stay with the static pages, and a wrong method is refused', async () => {
  expect(await answer(new Request(`${ORIGIN}/privacy`), env)).toBe(null)
  expect((await call('/api/personai')).status).toBe(405)
})

test('the CV comes from its repository, or from the copy of the site', async () => {
  const cv = await call('/cv/en')

  expect(await cv.text()).toBe('%PDF')
  expect(cv.headers.get('content-disposition')!).toMatch(/Marco-DAntonio-CV-en\.pdf/)
  cvExists = false
  expect((await call('/cv/it')).headers.get('location')).toBe('/MarcoDAntonioCV.pdf')
})

test('the forms work on each address of the site', async () => {
  for (const host of ['marcodantonio.it', 'www.marcodantonio.it', 'marcodantonio.com', 'www.marcodantonio.com']) {
    const body = form({ senderEmail: 'a@b.it', message: 'Hi' })
    const response = await call('/api/contact', { method: 'POST', body, headers: { host, origin: `https://${host}` } })

    expect(await response.json(), host).toStrictEqual({})
  }
})

test('the contact form sends a safe message, and says what went wrong', async () => {
  const send = (fields: Record<string, string>, headers = {}) =>
    call('/api/contact', { method: 'POST', body: form(fields), headers })
  const good = { senderEmail: 'a@b.it', message: '<b>Hi</b>\nMarco' }

  expect(await (await send(good)).json()).toStrictEqual({})
  const mail = asked.find(({ host }) => host === 'api.resend.com')!.body

  expect(mail).toMatch(/&lt;b&gt;Hi&lt;\/b&gt;<br>Marco/)
  expect(await (await send({ ...good, senderEmail: 'a' })).json()).toStrictEqual({ error: 'invalid' })
  expect(await (await send(good, { origin: 'https://other.example' })).json()).toStrictEqual({ error: 'security' })
  mailStatus = 422
  expect(await (await send(good)).json()).toStrictEqual({ error: 'failed' })
  checkPasses = false
  expect(await (await send(good)).json()).toStrictEqual({ error: 'security' })
})

test('the chat answers in plain text, and never reads a phone number', async () => {
  const ask = (headers = {}) =>
    post('/api/personai', { question: 'Java?', lang: 'en', turnstileToken: 'token' }, headers)

  expect(((await (await ask()).json()) as { answer: string }).answer).toBe('Marco knows Java.')
  expect(JSON.stringify(prompts)).not.toMatch(/\+39/)

  const same = { 'cf-connecting-ip': '10.9.9.9' }

  for (let i = 0; i < 8; i++) {
    await ask(same)
  }

  expect((await ask(same)).status).toBe(429)
})

test('the statistics need a yes, keep the codes of the visitor, and go away on request', async () => {
  const body = { page: '/', lang: 'it', theme: 'dark', events: [{ kind: 'open', name: '/' }] }
  const count = async () => (await env.VISITS.prepare('SELECT count(*) AS n FROM events').first<{ n: number }>())!.n

  expect((await post('/api/visits', body)).status).toBe(403)
  const saved = await post('/api/visits', body, { cookie: 'consent=yes' })
  const cookies = saved.headers.getSetCookie()

  expect(saved.status).toBe(204)
  expect(cookies.map((cookie) => cookie.split('=')[0])).toStrictEqual(['visitor', 'visit'])
  expect(cookies.every((cookie) => cookie.includes('HttpOnly; SameSite=Lax'))).toBeTruthy()
  expect(await count()).toBe(1)

  const known = cookies.map((cookie) => cookie.split(';')[0]).join('; ')
  const again = await post('/api/visits', body, { cookie: `consent=yes; ${known}` })

  expect(again.headers.getSetCookie().length).toBe(1)
  expect(await count()).toBe(2)
  expect((await call('/api/visits', { method: 'DELETE', headers: { cookie: known } })).status).toBe(204)
  expect(await count()).toBe(0)
})

test('the scores keep the best results first, and refuse an impossible one', async () => {
  const save = (name: string, value: number) => post('/api/scores', { game: 'race', name, value })

  expect((await save('AAA', 90_000)).status).toBe(204)
  expect((await save('BBB', 80_000)).status).toBe(204)
  expect((await save('CCC', 1)).status).toBe(400)
  expect(await (await call('/api/scores?game=race')).json()).toStrictEqual({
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
