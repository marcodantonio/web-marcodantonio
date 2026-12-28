import { expect, test, vi } from 'vitest'
import { finalizeHttp } from '../src/middleware-http.server'

test('leaves prerendered responses and ordinary page streams untouched', async () => {
  const request = new Request('https://example.test/page')
  const page = new Response('page')
  const next = vi.fn(async () => page)

  expect(await finalizeHttp({ request, isPrerendered: true }, next)).toBe(page)
  expect(await finalizeHttp({ request, isPrerendered: false }, next)).toBe(page)
  expect(next).toHaveBeenCalledTimes(2)
  expect(await page.text()).toBe('page')
})

test('strips the final HEAD body only after page middleware has added its headers', async () => {
  const request = new Request('https://example.test/page', { method: 'HEAD' })
  const next = vi.fn(async () => new Response('page', { status: 404, headers: { 'Content-Language': 'it' } }))
  const response = await finalizeHttp({ request, isPrerendered: false }, next)

  expect(next).toHaveBeenCalledOnce()
  expect(response.body).toBeNull()
  expect(response.status).toBe(404)
  expect(response.headers.get('Content-Language')).toBe('it')
})
