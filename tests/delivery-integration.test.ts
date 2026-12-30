import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { afterEach, expect, test, vi } from 'vitest'
import { sendContact } from '../worker/modules/contact'
import { deliveryFailures, recipient } from './delivery.fixture'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const submissions = [
  ...deliveryFailures.map((failure, index) => ({ ...failure, address: '192.0.2.' + (81 + index) })),
  { scenario: 'stale refusal', address: '192.0.2.91' },
  { scenario: 'stale receipt', address: '192.0.2.92' },
]

test.each(submissions)('contact quotas and replay after a $scenario submission', async (submission) => {
  const { scenario, address } = submission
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
    Object.assign(target, { DB: visits })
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

    if (!('sendOnce' in submission)) {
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
    send.mockImplementationOnce(submission.sendOnce)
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
