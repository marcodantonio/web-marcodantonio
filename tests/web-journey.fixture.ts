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

/** Public Worker health route. */
export const health = '/api/health'
/** Scope shared by visit cookies. */
export const cookiePath = '/'
/** Cookie names of the visitor and of one visit. */
export const cookies = { visitor: 'visitor', visit: 'visit' }
/** Identifiers in each format that this Worker has issued. */
export const identifiers = ['3f0c9a52-6d1e-4b7a-9c58-2e4f6a8b0c1d', '7b1d2c3e-4f50-4a61-8b72-9c83ad94be05']
/** Public page with recorded visits. */
export const page = '/it'
