import { expect, test } from 'vitest'
import { readJsonObject } from '../worker/lib/bounded-input'

const post = (body: string) => new Request('https://example.test', { method: 'POST', body })

test('keeps unknown properties and nested arrays for route-specific schemas', async () => {
  const value = { raw: '  original  ', flags: [false, null], nested: { value: 0 } }
  expect(await readJsonObject(post(JSON.stringify(value)), 256)).toStrictEqual(value)
})

test('rejects malformed or non-object bodies and enforces the byte limit', async () => {
  for (const body of ['null', '[]', '1', '{', '']) {
    expect(await readJsonObject(post(body), 10)).toBeUndefined()
  }

  expect(await readJsonObject(post('{"é":1}'), 7)).toBeUndefined()
  expect(await readJsonObject(post('{"é":1}'), 8)).toStrictEqual({ é: 1 })
  const request = post('{}')
  request.headers.set('Content-Length', '10')
  expect(await readJsonObject(request, 5)).toBeUndefined()
  expect(request.bodyUsed).toBe(false)
})

test('rejects invalid UTF-8 even when replacement characters would produce valid JSON', async () => {
  const body = new Uint8Array([123, 34, 97, 34, 58, 34, 255, 34, 125])
  const request = new Request('https://example.test', { method: 'POST', body })

  expect(await readJsonObject(request, body.byteLength)).toBeUndefined()
  expect(request.body?.locked).toBe(false)
})

test('cancels the stream on overflow and releases the reader', async () => {
  let canceled = false
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([123]))
      controller.enqueue(new Uint8Array([125]))
    },
    cancel() {
      canceled = true
    },
  })
  const init = { body, method: 'POST', duplex: 'half' } as const
  const request = new Request('https://example.test', init)

  expect(await readJsonObject(request, 1)).toBeUndefined()
  expect(canceled).toBe(true)
  expect(body.locked).toBe(false)
  expect(await readJsonObject(new Request('https://example.test'), 1)).toBeUndefined()
})

test('rejects overflow before the other stream branch finishes', async () => {
  const [body, sibling] = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([123, 125]))
    },
  }).tee()
  const init = { body, method: 'POST', duplex: 'half' } as const
  const request = new Request('https://example.test', init)

  try {
    expect(await readJsonObject(request, 1)).toBeUndefined()
    expect(request.body?.locked).toBe(false)
  } finally {
    await sibling.cancel()
  }
})
