import { CONSENT_SECONDS, readChoice } from '../../src/lib/consent-policy.ts'
import { isSecureUrl } from '../../src/lib/cookie-name.ts'
import { BoundedResponseError, readBoundedBytes } from '../lib/bounded-response.ts'
import { readSiteCookie, writeCookie } from '../lib/cookies.ts'
import { failure } from '../lib/http-response.ts'
import { isInputObject } from '../lib/input-validation.ts'
import { parseJsonInput } from '../lib/json-input.ts'
import { logFailure } from '../lib/safe-log.ts'
import { visitSessionSeconds } from './visit-context.ts'

const maxBatchBytes = 32 * 1024
const uuid = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/u

// The previous release used other names, paths and values. Its last cookie expires 180 days after the release.
// Remove after 2027-07-15.
const oldVisitor = /^(?:[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}|[\da-f]{64}|[\w-]{43})$/u
const oldNames = ['visitor', '__Host-visitor']
const expiredOldCookies = ['visitor', 'visit'].flatMap((name) =>
  ['/', '/api/visits'].map((path) => `${name}=; Path=${path}; Max-Age=0; HttpOnly; Secure; SameSite=Strict`)
)

/** Two paths can each hold a cookie with the same name, so read every pair. */
function visitorsOf(request: Request) {
  const pairs = (request.headers.get('Cookie') ?? '').split(';').map((pair) => pair.trim())

  return new Set(
    oldNames
      .flatMap((name) => pairs.filter((pair) => pair.startsWith(name + '=')).map((pair) => pair.slice(name.length + 1)))
      .filter((value) => oldVisitor.test(value))
  )
}

type Identity = { visitor: string; visit: string }

/** Everything that differs between sites: origin rule, limit, labels and storage. */
type VisitSite<Bindings, Batch> = {
  allowsOrigin(request: Request, url: URL): boolean
  limit?(request: Request): Response | undefined
  parse(body: Record<string, unknown>): Batch | null | undefined
  save(env: Bindings, batch: Batch, identity: Identity, headers: Headers): Promise<unknown>
  forget(env: Bindings, visitor: string): Promise<unknown>
}

async function readBatch<Batch>(request: Request, parse: VisitSite<never, Batch>['parse']) {
  try {
    const { body, headers } = request
    const bytes = await readBoundedBytes(new Response(body, { headers }), {
      maxBytes: maxBatchBytes,
      errorCode: 'payload_too_large',
    })

    return parse(parseJsonInput(bytes, isInputObject)) ?? failure('validation_error', 400)
  } catch (error) {
    return error instanceof BoundedResponseError ? failure(error.code, 413) : failure('validation_error', 400)
  }
}

function saved(cookies: string[]) {
  return new Response(null, { status: 204, headers: cookies.map((cookie): [string, string] => ['Set-Cookie', cookie]) })
}

/** Record and erase visits with one HTTP contract. The site keeps its own storage. */
export function visitHandlers<Bindings, Batch extends object>(site: VisitSite<Bindings, Batch>) {
  function identifier(request: Request, name: keyof Identity) {
    const value = readSiteCookie(request.headers.get('Cookie'), name, isSecureUrl(request.url))

    return value && (name === 'visitor' ? oldVisitor : uuid).test(value) ? value : undefined
  }

  function cookie({ url }: Request, name: keyof Identity, value: string, seconds: number) {
    return writeCookie(name, value, seconds, { secure: isSecureUrl(url) })
  }

  /** Check before the body is read. Withdrawal needs no consent. */
  function guard(request: Request, url: URL) {
    if (!site.allowsOrigin(request, url)) {
      return failure('wrong_origin', 403)
    }

    const limited = site.limit?.(request)

    if (limited) {
      return limited
    }

    const consented = request.method === 'DELETE' || readChoice(request.headers.get('Cookie') ?? '') === 'yes'

    return consented ? undefined : failure('no_consent', 403)
  }

  return {
    /** Without a yes in the cookie nothing is read or saved. */
    async save(request: Request, env: Bindings, url: URL): Promise<Response> {
      const refused = guard(request, url)

      if (refused) {
        return refused
      }

      const batch = await readBatch(request, site.parse)

      if (batch instanceof Response) {
        return batch
      }

      const known = identifier(request, 'visitor')
      const visitor = known ?? crypto.randomUUID()
      const visit = (known && identifier(request, 'visit')) ?? crypto.randomUUID()

      try {
        await site.save(env, batch, { visitor, visit }, request.headers)
      } catch {
        logFailure('visits: save failed')

        return failure('service_unavailable', 503)
      }

      const kept = cookie(request, 'visit', visit, visitSessionSeconds)

      // The visitor cookie keeps its first end date, as the privacy page says.
      return saved(known ? [kept] : [cookie(request, 'visitor', visitor, CONSENT_SECONDS), kept])
    },

    /** Withdrawal succeeds also without an identifier. */
    async forget(request: Request, env: Bindings, url: URL): Promise<Response> {
      const refused = guard(request, url)

      if (refused) {
        return refused
      }

      try {
        for (const visitor of visitorsOf(request)) {
          await site.forget(env, visitor)
        }
      } catch {
        // The cookies stay, so the next try can still find the rows.
        logFailure('visits: delete failed')

        return failure('service_unavailable', 503)
      }

      const current = [cookie(request, 'visitor', '', 0), cookie(request, 'visit', '', 0)]

      return saved(isSecureUrl(request.url) ? [...current, ...expiredOldCookies] : current)
    },
  }
}
