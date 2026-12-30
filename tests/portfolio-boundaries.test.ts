import { expect, test, vi } from 'vitest'
import { createVisitClient } from '../src/lib/visit-tracking'
import { registerRoute } from '../worker/lib/route-registration'
import { resolveMailSender } from '../worker/modules/mail-contract'

vi.mock('../src/lib/visit-tracking', { spy: true })

test('the portfolio transport rejects alternate endpoints and methods before fetch and defaults to private requests', async () => {
  const fetcher = vi.fn(async () => new Response(null, { status: 204 }))
  vi.stubGlobal('fetch', fetcher)

  try {
    await import('../src/lib/visits')
    const [request] = vi.mocked(createVisitClient).mock.calls[0]!
    const endpoint = '/api/visits'
    expect(() => request('/api/contact', { method: 'POST' })).toThrow('Invalid visit request')
    expect(() => request(endpoint, { method: 'GET' })).toThrow('Invalid visit request')
    expect(fetcher).not.toHaveBeenCalled()
    await request(endpoint, { method: 'POST' })
    await request(endpoint, { method: 'DELETE' })
    const defaults = {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      keepalive: true,
      referrerPolicy: 'origin',
    }

    expect(fetcher.mock.calls).toEqual([
      [
        endpoint,
        { ...defaults, method: 'POST', body: null, headers: new Headers({ 'Content-Type': 'application/json' }) },
      ],
      [endpoint, { ...defaults, method: 'DELETE', headers: new Headers(), body: null }],
    ])
  } finally {
    vi.unstubAllGlobals()
  }
})

test('relative health endpoints retain the API mount without a trailing slash', () => {
  expect(registerRoute('get', 'health', false, '/api')).toEqual({
    path: '/api/health',
    segments: ['api', 'health'],
    method: 'GET',
    middleware: false,
  })
})

test('an object with only a display name cannot supply a sender address', () => {
  expect(resolveMailSender({ name: 'Portfolio' })).toBeNull()
})
