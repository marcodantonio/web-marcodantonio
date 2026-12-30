import { vi } from 'vitest'
import { answer } from '../worker/api'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))

const limits: RateLimit = { limit: async () => ({ success: true }) }
const bindings = { PUBLIC_RATE_LIMIT: limits } as Env
/** Canonical public origin for synthetic requests. */
export const origin = 'https://marcodantonio.it'
/** Exercise the portfolio API with a local rate limiter. */
export async function dispatch(request: Request) {
  const response = await answer(request, bindings)

  if (!response) {
    throw new Error('Public API did not handle the request')
  }

  return response
}

/** Public Worker health route. */
export const health = '/api/health'
/** Scope shared by visit cookies. */
export const cookiePath = '/'
/** Visit cookie identifiers. */
export const codes = ['visit', 'visitor']
/** Expected public health response. */
export const healthBody = { ok: true }
/** Expected status after withdrawing consent. */
export const removalStatus = 204
