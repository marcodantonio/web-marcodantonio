import { logFailure } from '../lib/safe-log'
import { bindD1 } from '../lib/d1-access.ts'
import { CONSENT_SECONDS, readChoice } from '@/lib/consent-policy'
import { deviceOf, readBatch } from '@/lib/visits'
import { readCookie, writeCookie } from '../lib/cookies'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'
import { clickPlace, clickTarget, visitPage, visitView } from './visit-click.ts'
import { visitSource } from './visit-source.ts'

/** Random code of a browser. Only the server reads it. */
const VISITOR_COOKIE = 'visitor'
/** Random code of one visit. It ends after half an hour without events. */
const VISIT_COOKIE = 'visit'
const VISIT_SECONDS = 30 * 60
const KEEP_MS = 365 * 24 * 60 * 60 * 1000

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
const eventName = { open: visitPage, view: visitView, click: clickTarget }

const answer = (status: number, cookies: string[] = []) =>
  new Response(null, { status, headers: cookies.map((cookie): [string, string] => ['Set-Cookie', cookie]) })

/** The checks that both methods share. It returns the answer of a refused request. */
function refuse({ headers }: Request): Response | null {
  if (!isTrustedOrigin(getRequestOrigin(headers), headers.get('host'))) {
    return answer(403)
  }

  // Its own count: statistics must not use up the questions of the chat.
  const { allowed } = consumeRateLimit(`visits:${getClientFingerprint(headers)}`, {
    limit: 60,
    windowMs: 5 * 60 * 1000,
  })

  return allowed ? null : answer(429)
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
  const now = Date.now()
  const device = deviceOf(headers.get('user-agent'))
  const code = headers.get('cf-ipcountry') ?? ''
  const country = /^(?:[A-Z]{2}|T1)?$/u.test(code) ? code : 'other'
  const { lang, theme, events } = batch
  const page = visitPage(batch.page)
  const source = visitSource(batch.source)

  try {
    await VISITS.batch([
      bindD1(VISITS, 'DELETE FROM events WHERE at < ?', [now - KEEP_MS]),
      ...events.map(({ kind, name, place, seconds }) =>
        VISITS.prepare(INSERT).bind(
          now,
          visitor,
          visit,
          kind,
          eventName[kind](name),
          clickPlace(place),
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

  const kept = writeCookie(VISIT_COOKIE, visit, VISIT_SECONDS)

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
