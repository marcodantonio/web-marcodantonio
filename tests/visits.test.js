import assert from 'node:assert/strict'
import { test } from 'vitest'
import { deviceOf, readBatch, stableName } from '../src/lib/visits.ts'

const batch = (events, more = {}) => JSON.stringify({ page: '/', lang: 'it', theme: 'dark', events, ...more })

test('a batch keeps only known fields, and a wrong one is refused whole', () => {
  assert.deepEqual(
    readBatch(batch([{ kind: 'view', name: 'about', seconds: 12.6, email: 'x@y.z' }], { ip: '1.2.3.4' })),
    {
      page: '/',
      lang: 'it',
      theme: 'dark',
      source: '',
      events: [{ kind: 'view', name: 'about', place: '', seconds: 13 }],
    }
  )
  assert.equal(readBatch('no json'), null)
  assert.equal(readBatch('null'), null)
  assert.equal(readBatch(batch([])), null)
  assert.equal(readBatch(batch([{ kind: 'typed', name: 'secret' }])), null)
  assert.equal(readBatch(batch([{ kind: 'click', name: 'a'.repeat(201) }])), null)
  assert.equal(readBatch(batch([{ kind: 'view', name: 'about', seconds: -1 }])), null)
  assert.equal(readBatch(batch(Array(51).fill({ kind: 'click', name: 'x' }))), null)
})

test('a button has the same name in both languages', () => {
  assert.equal(stableName('Invia messaggio'), 'Send message')
  assert.equal(stableName('Send message'), 'Send message')
  assert.equal(stableName('Quali competenze ha?'), 'What are his skills?')
  assert.equal(stableName('?'), '?')
})

test('the device is a phone, a tablet or a desktop', () => {
  assert.equal(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148'), 'phone')
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile Safari/537.36'), 'phone')
  assert.equal(deviceOf('Mozilla/5.0 (Linux; Android 15; SM-X910) Chrome/140 Safari/537.36'), 'tablet')
  assert.equal(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15'), 'desktop')
  assert.equal(deviceOf(null), 'desktop')
})
