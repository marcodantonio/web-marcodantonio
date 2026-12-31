import { visitStore } from './visit-store'
import { visitHandlers } from './visit-http'
import { readBatch, type Batch } from '@/lib/visit-batch'
import { writeCookie } from '../lib/cookies'
import { limitFailure } from '../lib/rate-limit-http'
import { consumeRateLimit, getClientFingerprint, getRequestOrigin, isTrustedOrigin } from '../lib/security'

/** The events of the portfolio. */
export const store = visitStore({ name: 'events' })

/** The only identifier format that this Worker has issued. */
const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u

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
  save: store.save,
  forget: store.forget,
})
