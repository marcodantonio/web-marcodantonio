import { expect, it } from 'vitest'
import { matchesTurnstile, turnstileHostname } from '../worker/lib/turnstile-verification'

it('derives the expected hostname only from a configured HTTPS origin', () => {
  expect(turnstileHostname('https://example.test')).toBe('example.test')
  expect(turnstileHostname('https://example.test:9443/')).toBe('example.test')

  for (const origin of [
    null,
    undefined,
    '',
    'broken',
    'http://example.test',
    'https://example.test/form',
    'https://example.test/?x',
    'https://user@example.test/',
  ]) {
    expect(turnstileHostname(origin)).toBeUndefined()
  }
})

it('binds successful verification to one exact hostname and action', () => {
  const proof = { success: true, hostname: 'example.test', action: 'contact' }
  expect(matchesTurnstile(proof, proof.hostname, proof.action)).toBe(true)
  expect(matchesTurnstile({ ...proof, action: '' }, proof.hostname, '')).toBe(false)
  expect(matchesTurnstile({ ...proof, hostname: '' }, '', proof.action)).toBe(false)

  for (const result of [
    null,
    true,
    {},
    { success: 'true' },
    { success: true },
    { success: true, hostname: proof.hostname },
    { ...proof, hostname: 'example.test.invalid' },
    { ...proof, action: 'login' },
  ]) {
    expect(matchesTurnstile(result, proof.hostname, proof.action)).toBe(false)
  }
})
