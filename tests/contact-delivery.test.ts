import { matchesErrorLog } from './diagnostic'
import { afterEach, expect, test, vi } from 'vitest'
import { inboxUrl } from '../worker/lib/inbox-site'
import { sendContact } from '../worker/modules/contact'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('contact recognizes only simulated development mail and never retries through the cloud', async () => {
  vi.stubEnv('DEV', true)
  vi.stubEnv('PROD', false)
  const send = vi.fn()
  const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: true })
  const local: Partial<Env> = { TURNSTILE_SECRET_KEY: 'fixture', EMAIL: { send }, CONTACT_RATE_LIMIT: { limit } }
  const run = async () => ({ meta: { changes: 1 } })
  Object.assign(local, { DB: { prepare: () => ({ bind: () => ({ run }) }) } })
  Object.assign(local, { MAIL_INBOX_DEV: '1' })
  const relay = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', relay)
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const origin = 'http://localhost:8787'
  const submit = (receipt: string) => {
    relay
      .mockResolvedValueOnce(Response.json({ success: true, action: 'test' }))
      .mockResolvedValueOnce(Response.json({ status: receipt }))
    const body = new FormData()
    body.set('submissionId', crypto.randomUUID())
    body.set('senderEmail', 'reader@example.test')
    body.set('message', 'A private draft')
    body.set('cf-turnstile-response', 'proof')
    const headers = { origin, host: 'localhost:8787', 'cf-connecting-ip': '192.0.2.191' }

    return sendContact(new Request(origin + '/api/contact', { headers, method: 'POST', body }), local as Env)
  }

  const success = await submit('simulated')
  expect(success.status).toBe(200)
  expect(success.headers.get('Cache-Control')).toBe('no-store')
  expect(await success.json()).toEqual({})
  expect(relay).toHaveBeenNthCalledWith(2, inboxUrl, expect.objectContaining({ redirect: 'manual' }))
  const failed = await submit('accepted')
  expect(failed.status).toBe(502)
  expect(failed.headers.get('Cache-Control')).toBe('no-store')
  expect(await failed.json()).toEqual({ code: 'delivery_unconfirmed', message: expect.stringMatching(/\S/u) })
  expect(errors.mock.calls).toHaveLength(1)
  expect(matchesErrorLog(errors.mock.calls[0]!, 'contact: delivery failed')).toBe(true)
  expect(relay).toHaveBeenCalledTimes(4)
  expect(send).not.toHaveBeenCalled()
  expect(limit).toHaveBeenCalledTimes(2)
})

test('invalid form fields stop before the mail provider even after a successful challenge', async () => {
  vi.stubEnv('DEV', true)
  vi.stubEnv('PROD', false)
  const send = vi.fn()
  const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: true })
  const local: Partial<Env> = { TURNSTILE_SECRET_KEY: 'fixture', EMAIL: { send }, CONTACT_RATE_LIMIT: { limit } }
  const challenge = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ success: true, action: 'test' }))
  vi.stubGlobal('fetch', challenge)
  const origin = 'http://localhost:8787'
  const headers = { origin, host: 'localhost:8787', 'cf-connecting-ip': '192.0.2.192' }
  const fields: [string, string | Blob][] = [
    ['validation_error', 'Message'],
    ['reader@example.test', new Blob(['attachment'])],
    ['reader@example.test', 'a'.repeat(5001)],
  ]

  for (const [email, message] of fields) {
    const body = new FormData()
    body.set('submissionId', crypto.randomUUID())
    body.set('senderEmail', email)
    body.set('message', message)
    body.set('cf-turnstile-response', 'proof')
    const request = new Request(origin + '/api/contact', { headers, method: 'POST', body })
    const response = await sendContact(request, local as Env)
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ code: 'validation_error', message: expect.stringMatching(/\S/u) })
  }

  expect(challenge).toHaveBeenCalledTimes(fields.length)
  expect(send).not.toHaveBeenCalled()
})

test('contact rejects repeated fields instead of sending the first value', async () => {
  vi.stubEnv('DEV', true)
  vi.stubEnv('PROD', false)
  const send = vi.fn()
  const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: true })
  const local: Partial<Env> = { TURNSTILE_SECRET_KEY: 'fixture', EMAIL: { send }, CONTACT_RATE_LIMIT: { limit } }
  const challenge = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ success: true, action: 'test' }))
  vi.stubGlobal('fetch', challenge)
  const origin = 'http://localhost:8787'
  const headers = { origin, host: 'localhost:8787', 'cf-connecting-ip': '192.0.2.193' }
  const proof = 'cf-turnstile-response'

  for (const field of [proof, 'senderEmail', 'message']) {
    const body = new FormData()
    body.set('submissionId', crypto.randomUUID())
    body.set('senderEmail', 'reader@example.test')
    body.set('message', 'First draft')
    body.set(proof, 'proof')
    body.append(field, 'another value')
    const request = new Request(origin + '/api/contact', { headers, method: 'POST', body })
    const response = await sendContact(request, local as Env)
    expect(response.status).toBe(field === proof ? 403 : 400)
    expect(await response.json()).toEqual({
      code: field === proof ? 'invalid_turnstile' : 'validation_error',
      message: expect.stringMatching(/\S/u),
    })
  }

  expect(limit).toHaveBeenCalledTimes(3)
  expect(challenge).toHaveBeenCalledTimes(2)
  expect(send).not.toHaveBeenCalled()
})

test('missing email binding fails before reserving a contact submission', async () => {
  const prepare = vi.fn()
  const local: Partial<Env> = {
    TURNSTILE_SECRET_KEY: 'fixture',
    CONTACT_RATE_LIMIT: { limit: async () => ({ success: true }) },
  }
  Object.assign(local, { DB: { prepare } })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: true, action: 'test' })))
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const origin = 'http://localhost:8787'
  const headers = { origin, host: 'localhost:8787', 'cf-connecting-ip': '192.0.2.198' }
  const body = new FormData()
  body.set('submissionId', crypto.randomUUID())
  body.set('senderEmail', 'reader@example.test')
  body.set('message', 'Contact request')
  body.set('cf-turnstile-response', 'proof')
  const response = await sendContact(
    new Request(origin + '/api/contact', { headers, method: 'POST', body }),
    local as Env
  )
  expect(response.status).toBe(502)
  expect(await response.json()).toMatchObject({ code: 'internal_error' })
  expect(prepare).not.toHaveBeenCalled()
})
