import { isOtherSite } from './csrf-origin.ts'
import { failure } from './http-response.ts'
import { structuredLog } from './safe-log.ts'
import type { MiddlewareHandler } from './native-router.ts'

type Context = Parameters<MiddlewareHandler>[0]
type Refusal = 'wrong_origin' | 'csrf_mismatch'

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export const isWrite = (method: string) => !safeMethods.has(method.toUpperCase())

/**
 * The site decides when the proof is necessary. A refusal goes to the log only:
 * another site can send any number of them, so none can write to the database.
 */
export function guardWrites(code: Refusal, accepts: (c: Context) => boolean): MiddlewareHandler {
  return async (c, next) => {
    if (!isWrite(c.req.method) || accepts(c)) {
      return next()
    }

    structuredLog('warn', 'Write refused', { code, method: c.req.method })

    return failure(code, 403)
  }
}

/** Refuse another site before the limits, so it cannot use up the requests of a visitor. */
export function refuseOtherSites(callback?: string) {
  return guardWrites('wrong_origin', ({ req }) => req.path === callback || !isOtherSite(req.raw, req.routingUrl()))
}

/**
 * These calls start a session, so an old cookie is not proof of one: the origin protects them.
 * Every other write of a session also needs its proof.
 */
const sessionStart =
  /^\/api\/auth\/(?:apple\/callback|email(?:\/code)?|login|register|password-reset(?:\/confirm)?|magic-link\/(?:request|verify)|otp\/(?:request|verify)|passkeys\/(?:signup|login\/(?:options(?:-discoverable)?|verify))|recognized-browser\/login)$/u

export const startsSession = (path: string) => sessionStart.test(path)

/** A browser names its site in each write. Only a client without a session can omit it. */
export const acceptsWriteOrigin = (
  origin: string | undefined,
  isTrusted: (origin: string) => boolean,
  hasSession: boolean
) => (origin === undefined ? !hasSession : isTrusted(origin))
