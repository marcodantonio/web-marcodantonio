import { vi } from 'vitest'
import { answer } from '../worker/api'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))

const limits: RateLimit = { limit: async () => ({ success: true }) }
const bindings = { PUBLIC_RATE_LIMIT: limits } as Env
export const origin = 'https://marcodantonio.it'
export async function dispatch(request: Request) {
  const response = await answer(request, bindings)

  if (!response) {
    throw new Error('Public API did not handle the request')
  }

  return response
}

export const health = '/api/health'
export const cookiePath = '/'
export const codes = ['visit', 'visitor']
export const healthBody = { ok: true }
export const removalStatus = 204
