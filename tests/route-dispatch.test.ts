import { expect, test, vi } from 'vitest'
import { answer } from '../worker/api'

vi.mock('../worker/modules/crowd', () => ({ Crowd: class {}, joinCrowd: vi.fn() }))

test('literal routes keep static fallthrough and reject unregistered methods before consuming quota', async () => {
  const limit = vi.fn<RateLimit['limit']>().mockResolvedValue({ success: false })
  const limits: RateLimit = { limit }
  const env = { PUBLIC_RATE_LIMIT: limits } as Env
  const call = (path: string, method: string) => answer(new Request('https://site.example' + path, { method }), env)

  for (const path of ['/api/scores/', '/api//scores', '/api/unknown']) {
    expect((await call(path, 'GET'))?.status).toBe(404)
  }

  expect(await call('/api%2Fscores', 'GET')).toBeNull()

  for (const method of ['PATCH', 'constructor', 'toString']) {
    const response = await call('/api/scores', method)
    expect(response?.status).toBe(405)
    expect(response?.headers.get('Allow')).toBe('GET, HEAD, POST')
  }

  expect(limit).not.toHaveBeenCalled()
  expect((await call('/%61pi/%73cores?limit=1', 'HEAD'))?.status).toBe(429)
  expect(limit).toHaveBeenCalledExactlyOnceWith({ key: 'GET:/api/scores:anonymous' })
})
