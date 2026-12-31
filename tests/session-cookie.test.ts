import { expect, test } from 'vitest'
import { readSiteCookie, writeCookie } from '../worker/lib/cookies'
import { readCookie, readDecodedCookie } from '../worker/lib/session-cookie'

test('invalid raw whitespace cannot turn into a valid session credential', () => {
  expect(readCookie('sid=\u00a0token; sid=fallback', 'sid')).toBeUndefined()
  expect(readCookie('sid=token\r', 'sid')).toBeUndefined()
  expect(readDecodedCookie('sid=\tencoded%3D\t', 'sid')).toBe('encoded=')
})

test('session cookies match the first exact name and preserve opaque values', () => {
  expect(readCookie(null, 'sid')).toBeUndefined()
  expect(readCookie(undefined, 'sid')).toBeUndefined()
  expect(readCookie('sid2=x;sid; SID=y', 'sid')).toBeUndefined()
  expect(readCookie('other=x;sid = abc== ; sid=z', 'sid')).toBe('abc==')
  expect(readCookie('sid=; sid=z', 'sid')).toBe('')
  expect(readCookie('sid=a%3Db', 'sid')).toBe('a%3Db')
})

test('encoded session cookies decode once and reject malformed escapes', () => {
  expect(readDecodedCookie('other=x', 'sid')).toBeUndefined()
  expect(readDecodedCookie('sid=a%253Db%3D=', 'sid')).toBe('a%3Db==')
  expect(readDecodedCookie('sid=%GG==', 'sid')).toBeUndefined()
})

test('control characters cannot enter credentials through tabs or percent decoding', () => {
  expect(readCookie('sid=a\tb; sid=other', 'sid')).toBeUndefined()

  for (const escape of ['%00', '%09', '%0D%0A', '%7F', '%C2%85']) {
    expect(readDecodedCookie(`sid=a${escape}b; sid=other`, 'sid')).toBeUndefined()
  }

  expect(readCookie('sid=%00', 'sid')).toBe('%00')
  expect(readDecodedCookie('sid=%250A', 'sid')).toBe('%0A')
})

test('only HTTP spaces and tabs can surround a session cookie name', () => {
  expect(readCookie('sid\u00a0=wrong;\tsid\t=right', 'sid')).toBe('right')
  expect(readDecodedCookie('\u00a0sid=wrong', 'sid')).toBeUndefined()
})

test('a cookie that page code reads has no HttpOnly', () => {
  const line = writeCookie('csrf', 'proof', 60.9, { secure: true, readable: true })
  expect(line).toBe('__Host-csrf=proof; Path=/; Max-Age=60; Secure; SameSite=Strict')
  expect(readSiteCookie(line, 'csrf', true)).toBe('proof')
})

test('a cookie for a form from a provider is always Secure', () => {
  expect(writeCookie('oauth', 'flow', 60, { secure: false, sameSite: 'None' })).toBe(
    'oauth=flow; Path=/; Max-Age=60; HttpOnly; Secure; SameSite=None'
  )
})
