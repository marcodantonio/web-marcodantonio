import { expect, test, vi } from 'vitest'
import { locale } from '../src/i18n/locales'
import { finalizeHttp as createFinalizer, isHtmlResponse } from '../src/middleware-http.server'

const finalizeHttp = createFinalizer(locale)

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

test('does not access a request during prerendering', async () => {
  const page = new Response('static')
  const context = {
    isPrerendered: true,
    get request(): Request {
      throw new Error('No incoming request')
    },
  }

  expect(await finalizeHttp(context, async () => page)).toBe(page)
})

test('keeps the incoming HEAD method across a downstream rewrite and cancels the stream', async () => {
  const context = { request: new Request('https://example.test/', { method: 'HEAD' }), isPrerendered: false }
  const cancel = vi.fn()
  const response = await finalizeHttp(context, async () => {
    context.request = new Request('https://example.test/rewritten')

    return new Response(new ReadableStream({ cancel }), {
      status: 200,
      statusText: 'Rendered',
      headers: { 'Content-Length': '42', ETag: '"page"' },
    })
  })

  expect(response.body).toBeNull()
  expect(cancel).toHaveBeenCalledOnce()
  expect(response.statusText).toBe('Rendered')
  expect(response.headers.get('Content-Length')).toBe('42')
  expect(response.headers.get('ETag')).toBe('"page"')
})

test('recognizes HTML independently of casing and parameters, without matching other types', () => {
  const page = (type: string) => new Response(null, { headers: { 'Content-Type': type } })
  expect(isHtmlResponse(page('Text/HTML ; charset=utf-8'))).toBe(true)
  expect(isHtmlResponse(page('text/html-preview'))).toBe(false)
  expect(isHtmlResponse(new Response(null))).toBe(false)
})

test('localized HTML errors are private and excluded from search results', async () => {
  const request = new Request('https://example.test/en/missing')
  const response = await finalizeHttp(
    { request, isPrerendered: false },
    async () =>
      new Response('missing', { status: 404, headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public' } })
  )

  expect(response.headers.get('Content-Language')).toBe('en')
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
})
