import { expect, test } from 'vitest'
import { stableName } from '../src/lib/stable-name.ts'
import { readBatch } from '../src/lib/visit-batch.ts'
import { deviceOf } from '../src/lib/visit-data.ts'

const batch = (events: unknown[], more = {}) => ({
  page: '/it',
  language: 'it',
  theme: 'dark',
  source: '',
  events,
  ...more,
})

test('a batch rejects unknown fields, and a wrong one is refused whole', () => {
  expect(
    readBatch(batch([{ kind: 'view', name: 'about', seconds: 12.6, email: 'x@y.z' }], { ip: '1.2.3.4' }))
  ).toBeUndefined()
  expect(readBatch(batch([{ kind: 'view', name: 'about', seconds: 13 }]))).toStrictEqual({
    page: '/it',
    language: 'it',
    theme: 'dark',
    source: '',
    events: [{ kind: 'view', name: 'about', place: '', seconds: 13 }],
  })
  expect(readBatch('no json')).toBeUndefined()
  expect(readBatch(null)).toBeUndefined()
  expect(readBatch(batch([]))).toBeUndefined()
  expect(readBatch(batch([{ kind: 'typed', name: 'secret' }]))).toBeUndefined()
  expect(readBatch(batch([{ kind: 'click', name: 'a'.repeat(201) }]))).toBeUndefined()
  expect(readBatch(batch([{ kind: 'view', name: 'about', seconds: -1 }]))).toBeUndefined()
  expect(readBatch(batch(Array(51).fill({ kind: 'click', name: 'x' })))).toBeUndefined()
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

test('requires the language field and rejects aliases even alongside a valid language', () => {
  const events = [{ kind: 'open', name: '/it' }]
  const current = { page: '/it', language: 'it', theme: 'dark', source: '', events }
  expect(readBatch(current)?.language).toBe('it')
  expect(readBatch({ ...current, language: undefined, lang: 'it' })).toBeUndefined()
  expect(readBatch(batch(events, { lang: 'it' }))).toBeUndefined()
  expect(readBatch(batch(events, { language: 'en' }))?.language).toBe('en')
  expect(readBatch(batch(events, { language: 'unknown' }))).toBeUndefined()
})
