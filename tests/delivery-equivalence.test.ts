import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { afterEach, expect, test, vi } from 'vitest'
import { sendContact } from '../worker/modules/contact'
import { bindingLimitResponse } from '../worker/lib/rate-limit-decision'
import { prepareMailDelivery } from '../worker/modules/mail-contract'

const recipient = 'reader@example.test'
const letter = { from: 'sender@example.test', to: recipient, subject: 'Notice', text: 'Message' }

test.each([
  { status: 429, success: false, retry: '60' },
  { status: 503, success: null, retry: null },
])('quota failure $status stops delivery and exposes only a valid retry hint', async ({ status, success, retry }) => {
  const limit = vi.fn(async () => {
    if (success === null) {
      throw new Error('offline')
    }

    return { success }
  })
  const response = await bindingLimitResponse(
    { limit },
    'mail:account',
    (code) => new Response(null, { status: code, headers: { 'Retry-After': '999' } })
  )
  expect(limit).toHaveBeenCalledExactlyOnceWith({ key: 'mail:account' })
  expect(response?.status).toBe(status)
  expect(response?.headers.get('Retry-After')).toBe(retry)
  expect(response?.headers.get('Cache-Control')).toBe('no-store')
})

test.each([
  { scenario: 'receipt', action: 'complete' },
  { scenario: 'refusal', action: 'retry' },
  { scenario: 'timeout', action: 'reconcile' },
  { scenario: 'blank receipt', action: 'reconcile' },
])('$scenario produces one provider call and the same decision on replay', async ({ scenario, action }) => {
  const send = vi.fn(async () => {
    if (scenario === 'timeout') {
      throw new TypeError('connection closed')
    }

    if (scenario === 'refusal') {
      throw new Error('E_RATE_LIMIT_EXCEEDED')
    }

    return { messageId: scenario === 'receipt' ? 'accepted' : ' ' }
  })
  const deliver = prepareMailDelivery(letter, { inbox: null, binding: { send } })
  const [first, concurrent] = await Promise.all([deliver(), deliver()])
  expect(first.action).toBe(action)
  expect(concurrent).toEqual(first)
  expect(await deliver()).toEqual(first)
  expect(send).toHaveBeenCalledExactlyOnceWith(letter)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const submissions = [
  { scenario: 'refused', address: '192.0.2.81' },
  { scenario: 'uncertain', address: '192.0.2.82' },
  { scenario: 'stale refusal', address: '192.0.2.83' },
  { scenario: 'stale receipt', address: '192.0.2.84' },
]

test.each(submissions)('contact quotas and replay after a $scenario submission', async ({ scenario, address }) => {
  const sql = new DatabaseSync(':memory:')

  try {
    sql.exec(readFileSync('migrations/0003_contact_delivery.sql', 'utf8'))
    const visits = {
      prepare(query: string) {
        const statement = sql.prepare(query)

        return {
          bind: (...values: SQLInputValue[]) => ({
            first: async () => statement.get(...values) ?? null,
            run: async () => ({ meta: { changes: Number(statement.run(...values).changes) } }),
          }),
        }
      },
    }

    vi.stubEnv('DEV', true)
    vi.stubEnv('PROD', false)
    const proof = vi.fn(async () => Response.json({ success: true }))
    vi.stubGlobal('fetch', proof)
    const send = vi.fn().mockResolvedValue({ messageId: 'receipt' })
    const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: true })
    limit.mockResolvedValueOnce({ success: false }).mockRejectedValueOnce(new Error('offline'))
    const target: Partial<Env> = { EMAIL: { send }, CONTACT_RATE_LIMIT: { limit } }
    Object.assign(target, { VISITS: visits, CONTACT_FROM_EMAIL: letter.from })
    const submissionId = crypto.randomUUID()
    const origin = 'http://localhost:8787'
    const submit = () => {
      const body = new FormData()
      body.set('submissionId', submissionId)
      body.set('senderEmail', recipient)
      body.set('message', 'A test message')
      body.set('cf-turnstile-response', 'proof')
      const headers = { origin, host: 'localhost:8787', 'cf-connecting-ip': address }

      return sendContact(new Request(origin + '/api/contact', { headers, method: 'POST', body }), target as Env)
    }

    const denied = await submit()
    expect(denied.status).toBe(429)
    expect(denied.headers.get('Retry-After')).toBe('60')
    const offline = await submit()
    expect(offline.status).toBe(503)
    expect(offline.headers.has('Retry-After')).toBe(false)
    expect(proof).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
    const claim = sql.prepare('SELECT accepted FROM contact_delivery WHERE submission_id = ?')
    expect(claim.get(submissionId)).toBeUndefined()

    if (scenario === 'stale refusal' || scenario === 'stale receipt') {
      send.mockImplementationOnce(async () => {
        sql.prepare("UPDATE contact_delivery SET fingerprint = 'replacement' WHERE submission_id = ?").run(submissionId)

        if (scenario === 'stale refusal') {
          throw new Error('E_RATE_LIMIT_EXCEEDED')
        }

        return { messageId: 'original' }
      })
      const stale = await submit()
      expect(stale.status).toBe(502)
      expect(await stale.json()).toEqual({
        error: 'uncertain',
        code: 'uncertain',
        message: expect.stringMatching(/\S/u),
      })
      expect(claim.get(submissionId)).toEqual({ accepted: 0 })
      expect((await submit()).status).toBe(400)
      expect(send).toHaveBeenCalledOnce()

      return
    }

    const refused = scenario === 'refused'
    send.mockRejectedValueOnce(refused ? new Error('E_RATE_LIMIT_EXCEEDED') : new TypeError('offline'))
    const failed = await submit()
    expect(failed.status).toBe(502)
    expect(await failed.json()).toEqual({
      error: refused ? 'failed' : 'uncertain',
      code: refused ? 'failed' : 'uncertain',
      message: expect.stringMatching(/\S/u),
    })
    expect(send).toHaveBeenCalledOnce()
    expect(claim.get(submissionId)).toEqual(refused ? undefined : { accepted: 0 })
    expect((await submit()).status).toBe(refused ? 200 : 502)
    expect((await submit()).status).toBe(refused ? 200 : 502)
    expect(claim.get(submissionId)).toEqual({ accepted: refused ? 1 : 0 })
    expect(send).toHaveBeenCalledTimes(refused ? 2 : 1)
    expect(limit).toHaveBeenCalledTimes(5)
  } finally {
    sql.close()
  }
})
