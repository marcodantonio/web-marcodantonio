import { expect, test } from 'vitest'
import { failure, json } from '../worker/lib/http-response'

test('keeps transport metadata out of the public error', async () => {
  const response = failure('limit', 429, { 'Retry-After': '12' })

  expect(response.status).toBe(429)
  expect(response.headers.get('Retry-After')).toBe('12')
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await response.json()).toStrictEqual({ error: 'limit' })
})

test('keeps response headers and defaults to no-store', async () => {
  const response = json({}, 201, new Headers({ 'Set-Cookie': 'a=b' }))

  expect(response.headers.get('Set-Cookie')).toBe('a=b')
  expect(response.status).toBe(201)
  expect(json({}).headers.get('Cache-Control')).toBe('no-store')
  expect(failure('bad', 400).status).toBe(400)
})
