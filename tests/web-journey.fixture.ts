import { vi } from 'vitest'
import { answer } from '../worker/api'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))

const limits: RateLimit = { limit: async () => ({ success: true }) }
/** Canonical public origin for synthetic requests. */
export const origin = 'https://marcodantonio.it'
/** Exercise the portfolio API with a local rate limiter. */
export async function dispatch(request: Request, db?: D1Database) {
  const response = await answer(request, { PUBLIC_RATE_LIMIT: limits, DB: db } as Env)

  if (!response) {
    throw new Error('Public API did not handle the request')
  }

  return response
}

/** Public page with recorded visits. */
export const page = '/it'
