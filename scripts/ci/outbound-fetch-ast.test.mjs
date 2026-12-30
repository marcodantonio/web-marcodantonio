import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkOutboundFetch } from './check-outbound-fetch.mjs'

test('reviews indirect network calls through global aliases, including computed names', () => {
  for (const expression of [
    'Reflect.get(window, "fetch")(target)',
    'const host = globalThis; host[key](target)',
    'const host = self; Reflect.get(host, name)(target)',
    'const host = window; const { [key]: send } = host; send(target)',
    'const host = globalThis; const next = host; next[key](target)',
    'const host = window as Window; host[name](target)',
    'const client = fetch; client(target)',
  ]) {
    const source = `function request(target: string) {
  ${expression}
}`
    const problems = checkOutboundFetch('worker/example.ts', source)
    assert.equal(problems.length, 1, expression)
    assert.match(problems[0], /worker\/example.ts:2:\d+ .*fetch/iu)
    assert.doesNotMatch(problems[0], /target/u)
  }
})

test('permits data access and type annotations without resolving imports or executing application code', () => {
  const code = [
    "import { state } from './absent'",
    'type Transport = typeof fetch',
    'const copy = state',
    'const entry = copy[key]',
    'const value = Reflect.get(state, name)',
    "throw new Error('an audit never runs the application')",
  ]
  assert.deepEqual(checkOutboundFetch('src/example.ts', code.join('\n')), [])
})

test('requires the named inbox import and the original capture request', () => {
  const file = 'worker/modules/mail-contract.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const [before, after] of [
    ['../lib/inbox-site.ts', '../lib/other.ts'],
    ['import { inboxUrl }', 'import type { inboxUrl }'],
    ['import { inboxUrl }', 'import { other as inboxUrl }'],
    ['fetch(inboxUrl,', 'fetch(env.SMTP_RELAY_URL,'],
    ["method: 'POST'", "method: 'GET'"],
    ["redirect: 'manual'", "redirect: 'follow'"],
    ['AbortSignal.timeout(receiptTimeoutMs)', 'AbortSignal.timeout(0)'],
    ['const receiptTimeoutMs = 10_000', 'const receiptTimeoutMs = 99_000'],
    ['JSON.stringify(letter)', 'JSON.stringify(other)'],
  ]) {
    assert.ok(checkOutboundFetch(file, source.replaceAll(before, after)).length, before)
  }
})

test('requires the site-specific loopback URL as an exported string constant', () => {
  const file = 'worker/lib/inbox-site.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const changed of [
    source.replace('127.0.0.1', 'localhost'),
    source.replace('export const inboxTitle', 'export let inboxTitle'),
    source.replace('inboxTitle', 'otherTitle'),
    source + "\nexport const alternate = 'http://127.0.0.1:8029/send-email'",
    source.replace(/:802[5-8]/u, ':8029'),
    source.replace('/send-email', '/send-email?next'),
    source.replace('export const inboxUrl', 'const inboxUrl'),
    source.replace('export const inboxUrl', 'export let inboxUrl'),
    source.replace('inboxUrl = ', "inboxUrl = '' + "),
  ]) {
    assert.ok(checkOutboundFetch(file, changed).length)
  }
})
