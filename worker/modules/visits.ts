import { bindD1 } from '../lib/d1-access.ts'
import { visitContext, visitRows } from './visit-context'
import { visitHandlers } from './visit-http'
import { readBatch, type Batch } from '@/lib/visit-batch'
import { writeCookie } from '../lib/cookies'
import { limitFailure } from '../lib/rate-limit-http'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'

/** Share the visit retention policy with the daily job on days without traffic. */
export async function expireVisits(db: D1Database, now: number) {
  const { expiredBefore } = visitContext(new Headers(), now)
  await bindD1(db, 'DELETE FROM events WHERE at < ?', [expiredBefore]).run()
}

/** The only identifier format that this Worker has issued. */
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u

const COLUMNS = [
  'at',
  'visitor',
  'visit',
  'kind',
  'name',
  'place',
  'seconds',
  'page',
  'language',
  'theme',
  'device',
  'country',
  'source',
]
const INSERT = `INSERT INTO events (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`

/** The checks and answers are common. Origin rule, limit, labels and table belong to this site. */
export const visits = visitHandlers<Env, Batch>({
  cookies: { visitor: 'visitor', visit: 'visit' },
  writeCookie,
  isIdentifier: (value) => UUID.test(value),
  createIdentifier: () => crypto.randomUUID(),
  allowsOrigin: ({ headers }) => isTrustedOrigin(getRequestOrigin(headers), headers.get('host')),
  limit({ headers }) {
    // Its own count: statistics must not use up the questions of the chat.
    const { allowed, retryAfterSeconds } = consumeRateLimit(`visits:${getClientFingerprint(headers)}`, {
      limit: 60,
      windowMs: 5 * 60 * 1000,
    })

    return allowed ? undefined : limitFailure(retryAfterSeconds)
  },
  parse: readBatch,
  save({ DB }, batch, identity, headers) {
    const { expiredBefore, rows } = visitRows(batch, identity, headers)

    return DB.batch([
      bindD1(DB, 'DELETE FROM events WHERE at < ?', [expiredBefore]),
      ...rows.map((params) => bindD1(DB, INSERT, params)),
    ])
  },
  forget: ({ DB }, visitor) => bindD1(DB, 'DELETE FROM events WHERE visitor = ?', [visitor]).run(),
})
