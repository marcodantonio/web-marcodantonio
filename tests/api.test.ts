import assert from 'node:assert/strict'
import { env as local } from 'cloudflare:workers'
import { afterAll, beforeAll, beforeEach, test } from 'vitest'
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

  assert.ok(response, `${path} has no answer`)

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

  assert.equal(moved?.status, 307)
  assert.equal(moved?.headers.get('location'), '/en?utm_source=cv')
  assert.equal(await home({ 'accept-language': 'it-IT' }), null)
  assert.equal(await home({ 'accept-language': 'en-US', cookie: 'a=1; lang=it' }), null)
})

test('other addresses stay with the static pages, and a wrong method is refused', async () => {
  assert.equal(await answer(new Request(`${ORIGIN}/privacy`), env), null)
  assert.equal((await call('/api/personai')).status, 405)
})

test('the CV comes from its repository, or from the copy of the site', async () => {
  const cv = await call('/cv/en')

  assert.equal(await cv.text(), '%PDF')
  assert.match(cv.headers.get('content-disposition')!, /Marco-DAntonio-CV-en\.pdf/)
  cvExists = false
  assert.equal((await call('/cv/it')).headers.get('location'), '/MarcoDAntonioCV.pdf')
})

test('the forms work on each address of the site', async () => {
  for (const host of ['marcodantonio.it', 'www.marcodantonio.it', 'marcodantonio.com', 'www.marcodantonio.com']) {
    const body = form({ senderEmail: 'a@b.it', message: 'Hi' })
    const response = await call('/api/contact', { method: 'POST', body, headers: { host, origin: `https://${host}` } })

    assert.deepEqual(await response.json(), {}, host)
  }
})

test('the contact form sends a safe message, and says what went wrong', async () => {
  const send = (fields: Record<string, string>, headers = {}) =>
    call('/api/contact', { method: 'POST', body: form(fields), headers })
  const good = { senderEmail: 'a@b.it', message: '<b>Hi</b>\nMarco' }

  assert.deepEqual(await (await send(good)).json(), {})
  const mail = asked.find(({ host }) => host === 'api.resend.com')!.body

  assert.match(mail, /&lt;b&gt;Hi&lt;\/b&gt;<br>Marco/)
  assert.deepEqual(await (await send({ ...good, senderEmail: 'a' })).json(), { error: 'invalid' })
  assert.deepEqual(await (await send(good, { origin: 'https://other.example' })).json(), { error: 'security' })
  mailStatus = 422
  assert.deepEqual(await (await send(good)).json(), { error: 'failed' })
  checkPasses = false
  assert.deepEqual(await (await send(good)).json(), { error: 'security' })
})

test('the chat answers in plain text, and never reads a phone number', async () => {
  const ask = (headers = {}) =>
    post('/api/personai', { question: 'Java?', lang: 'en', turnstileToken: 'token' }, headers)

  assert.equal(((await (await ask()).json()) as { answer: string }).answer, 'Marco knows Java.')
  assert.doesNotMatch(JSON.stringify(prompts), /\+39/)

  const same = { 'cf-connecting-ip': '10.9.9.9' }

  for (let i = 0; i < 8; i++) {
    await ask(same)
  }

  assert.equal((await ask(same)).status, 429)
})

test('the statistics need a yes, keep the codes of the visitor, and go away on request', async () => {
  const body = { page: '/', lang: 'it', theme: 'dark', events: [{ kind: 'open', name: '/' }] }
  const count = async () => (await env.VISITS.prepare('SELECT count(*) AS n FROM events').first<{ n: number }>())!.n

  assert.equal((await post('/api/visits', body)).status, 403)
  const saved = await post('/api/visits', body, { cookie: 'consent=yes' })
  const cookies = saved.headers.getSetCookie()

  assert.equal(saved.status, 204)
  assert.deepEqual(
    cookies.map((cookie) => cookie.split('=')[0]),
    ['visitor', 'visit']
  )
  assert.ok(cookies.every((cookie) => cookie.includes('HttpOnly; SameSite=Lax')))
  assert.equal(await count(), 1)

  const known = cookies.map((cookie) => cookie.split(';')[0]).join('; ')
  const again = await post('/api/visits', body, { cookie: `consent=yes; ${known}` })

  assert.equal(again.headers.getSetCookie().length, 1)
  assert.equal(await count(), 2)
  assert.equal((await call('/api/visits', { method: 'DELETE', headers: { cookie: known } })).status, 204)
  assert.equal(await count(), 0)
})

test('the scores keep the best results first, and refuse an impossible one', async () => {
  const save = (name: string, value: number) => post('/api/scores', { game: 'race', name, value })

  assert.equal((await save('AAA', 90_000)).status, 204)
  assert.equal((await save('BBB', 80_000)).status, 204)
  assert.equal((await save('CCC', 1)).status, 400)
  assert.deepEqual(await (await call('/api/scores?game=race')).json(), {
    scores: [
      { name: 'BBB', value: 80_000 },
      { name: 'AAA', value: 90_000 },
    ],
  })
  assert.equal((await call('/api/scores?game=chess')).status, 400)
})

test('the live connection of the map needs a WebSocket from this site', async () => {
  assert.equal((await call('/api/crowd')).status, 426)
  assert.equal(
    (await call('/api/crowd', { headers: { upgrade: 'websocket', origin: 'https://other.example' } })).status,
    403
  )
})
