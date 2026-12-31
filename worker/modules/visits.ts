import { visitStore } from './visit-store'
import { visitHandlers } from './visit-http'
import { readBatch, type Batch } from '@/lib/visit-batch'
import { limitFailure } from '../lib/rate-limit-http'
import { consumeRateLimit, getClientFingerprint } from '../lib/memory-rate-limit'
import { getRequestOrigin, isTrustedOrigin } from '../lib/request-origin'

/** The checks and answers are common. The origin rule, the limit and the labels belong to this site. */
export const visits = visitHandlers<Env, Batch>({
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
  save: visitStore.save,
  forget: visitStore.forget,
})
