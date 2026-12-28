import { logFailure } from '../lib/safe-log'
import { bindD1 } from '../lib/d1-access.ts'
import { CONSENT_SECONDS, readChoice } from '@/lib/consent-policy'
import { visitContext, visitSessionSeconds } from './visit-context'
import { readBatch } from '@/lib/visit-batch'
import { readCookie, writeCookie } from '../lib/cookies'
import { emptyLimitFailure } from '../lib/rate-limit'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'

/** Share the visit retention policy with the daily job on days without traffic. */
export async function expireVisits(db: D1Database, now: number) {
  const { expiredBefore } = visitContext(new Headers(), now)
  await bindD1(db, 'DELETE FROM events WHERE at < ?', [expiredBefore]).run()
}

/** Random code of a browser. Only the server reads it. */
const VISITOR_COOKIE = 'visitor'
/** Random code of one visit. It ends after half an hour without events. */
const VISIT_COOKIE = 'visit'

const COLUMNS = [
  'at',
  'visitor',
  'visit',
  'kind',
  'name',
  'place',
  'seconds',
  'page',
  'lang',
  'theme',
  'device',
  'country',
  'source',
]
const INSERT = `INSERT INTO events (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`

const answer = (status: number, cookies: string[] = []) =>
  new Response(null, { status, headers: cookies.map((cookie): [string, string] => ['Set-Cookie', cookie]) })

/** The checks that both methods share. It returns the answer of a refused request. */
function refuse({ headers }: Request): Response | null {
  if (!isTrustedOrigin(getRequestOrigin(headers), headers.get('host'))) {
    return answer(403)
  }

  // Its own count: statistics must not use up the questions of the chat.
  const { allowed, retryAfterSeconds } = consumeRateLimit(`visits:${getClientFingerprint(headers)}`, {
    limit: 60,
    windowMs: 5 * 60 * 1000,
  })

  return allowed ? null : emptyLimitFailure(retryAfterSeconds)
}

/** Saves what a visitor saw and clicked. Without a yes in the cookie it saves nothing. */
export async function saveVisits(request: Request, { VISITS }: Env) {
  const { headers } = request
  const refused = refuse(request)

  if (refused) {
    return refused
  }

  if (readChoice(headers.get('cookie') ?? '') !== 'yes') {
    return answer(403)
  }

  const batch = readBatch(await request.text())

  if (!batch) {
    return answer(400)
  }

  const known = readCookie(headers, VISITOR_COOKIE)
  const visitor = known ?? crypto.randomUUID()
  const visit = readCookie(headers, VISIT_COOKIE) ?? crypto.randomUUID()
  const { at, expiredBefore, device, country } = visitContext(headers)
  const { page, lang, theme, source, events } = batch

  try {
    await VISITS.batch([
      bindD1(VISITS, 'DELETE FROM events WHERE at < ?', [expiredBefore]),
      ...events.map(({ kind, name, place, seconds }) =>
        VISITS.prepare(INSERT).bind(
          at,
          visitor,
          visit,
          kind,
          name,
          place,
          seconds,
          page,
          lang,
          theme,
          device,
          country,
          source
        )
      ),
    ])
  } catch {
    logFailure('visits: save failed')

    return answer(503)
  }

  const kept = writeCookie(VISIT_COOKIE, visit, visitSessionSeconds)

  return answer(204, known ? [kept] : [writeCookie(VISITOR_COOKIE, visitor, CONSENT_SECONDS), kept])
}

/** The visitor changed their mind: their rows and their codes go. */
export async function forgetVisitor(request: Request, { VISITS }: Env) {
  const refused = refuse(request)

  if (refused) {
    return refused
  }

  const visitor = readCookie(request.headers, VISITOR_COOKIE)

  if (visitor) {
    try {
      await bindD1(VISITS, 'DELETE FROM events WHERE visitor = ?', [visitor]).run()
    } catch {
      // The code stays, so the next try can still find the rows.
      logFailure('visits: delete failed')

      return answer(503)
    }
  }

  return answer(
    204,
    [VISITOR_COOKIE, VISIT_COOKIE].map((name) => writeCookie(name, '', 0))
  )
}
