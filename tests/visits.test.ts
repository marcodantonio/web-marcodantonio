import { expect, test } from 'vitest'
import { deviceOf, readBatch, stableName } from '../src/lib/visit-batch.ts'

const batch = (events: unknown[], more = {}) =>
  JSON.stringify({ page: '/', lang: 'it', theme: 'dark', events, ...more })

test('a batch keeps only known fields, and a wrong one is refused whole', () => {
  expect(
    readBatch(batch([{ kind: 'view', name: 'about', seconds: 12.6, email: 'x@y.z' }], { ip: '1.2.3.4' }))
  ).toStrictEqual({
    page: '/',
    language: 'it',
    theme: 'dark',
    source: '',
    events: [{ kind: 'view', name: 'about', place: '', seconds: 13 }],
  })
  expect(readBatch('no json')).toBe(null)
  expect(readBatch('null')).toBe(null)
  expect(readBatch(batch([]))).toBe(null)
  expect(readBatch(batch([{ kind: 'typed', name: 'secret' }]))).toBe(null)
  expect(readBatch(batch([{ kind: 'click', name: 'a'.repeat(201) }]))).toBe(null)
  expect(readBatch(batch([{ kind: 'view', name: 'about', seconds: -1 }]))).toBe(null)
  expect(readBatch(batch(Array(51).fill({ kind: 'click', name: 'x' })))).toBe(null)
})

test('a button has the same name in both languages', () => {
  expect(stableName('Invia messaggio')).toBe('Send message')
  expect(stableName('Send message')).toBe('Send message')
  expect(stableName('Quali competenze ha?')).toBe('What are his skills?')
  expect(stableName('?')).toBe('?')
})

test('the device is a phone, a tablet or a desktop', () => {
  expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148')).toBe('phone')
  expect(deviceOf('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile Safari/537.36')).toBe('phone')
  expect(deviceOf('Mozilla/5.0 (Linux; Android 15; SM-X910) Chrome/140 Safari/537.36')).toBe('tablet')
  expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15')).toBe('desktop')
  expect(deviceOf(null)).toBe('desktop')
})

test('normalizes historical payloads without letting an alias override an invalid language', () => {
  const events = [{ kind: 'open', name: '/' }]
  const current = { page: '/', language: 'it', theme: 'dark', events }
  expect(readBatch(JSON.stringify(current))).toStrictEqual(readBatch(batch(events)))
  expect(readBatch(batch(events, { language: 'en' }))?.language).toBe('en')
  expect(readBatch(batch(events, { language: 'unknown' }))).toBeNull()
})
