import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkOutboundFetch } from './check-outbound-fetch.mjs'

test('reports every unapproved call with a location and never prints payloads', () => {
  const issues = checkOutboundFetch('src/new.tsx', '// intro\nfetch /* text */ ("private")\nvoid fetch(url)')
  assert.equal(issues.length, 2)
  assert.match(issues[0], /src\/new\.tsx:2:\d+.*fetch/iu)
  assert.match(issues[1], /src\/new\.tsx:3:\d+/u)
  assert.doesNotMatch(issues.join('\n'), /private/u)
})

test('rejects indirect access to the browser or Worker transport', () => {
  for (const expression of [
    'window.fetch(url)',
    'globalThis["fetch"]?.(url)',
    'self?.fetch(url)',
    '(fetch as typeof fetch)(url)',
    'const send = fetch; send(url)',
    'const { fetch: send } = self; send(url)',
    'const { fetch } = globalThis',
    'const { send = fetch } = options; send(url)',
    'const send = window.fetch.bind(window)',
    'const tools = { fetch }',
    'requests.map(fetch)',
    'other.fetch(url)',
    'globalThis[key](url)',
    'const { ["fetch"]: send } = window',
    'const { "fetch": send } = self',
    'const { [key]: send } = globalThis',
    '({ fetch: send } = self)',
    'const { fetch: send } = other',
    'fetch.call(globalThis, url)',
  ]) {
    assert.equal(checkOutboundFetch('worker/new.ts', expression).length, 1, expression)
  }
})

test('ignores declarations, types, strings, comments and unrelated methods', () => {
  const source = [
    '// fetch(url)',
    'const label = "window.fetch(url)"',
    'type Transport = typeof fetch',
    'export default { async fetch(request: Request) {',
    '  return answer(request)',
    '} }',
    'class Crowd { async fetch() {',
    '  return respond()',
    '} }',
    'guardRef.current?.prepare()',
    'navigation.prefetch(path)',
    'const example = { fetch: handler }',
    'const defaults = supplied ?? { fetch: handler }',
    'export async function fetch(request: Request) {',
    '  return answer(request)',
    '}',
  ]
  assert.deepEqual(checkOutboundFetch('worker/handler.ts', source.join('\n')), [])
})

test('checks executable Astro code without treating markup or code samples as calls', () => {
  const page = [
    '---',
    'const result = await fetch(url)',
    'type Transport = typeof fetch',
    '---',
    '<code>fetch(url)</code>',
    '<p>{fetch(url)}</p>',
    '<p {...fetch(input)} />',
    '<script>const item = { fetch: handler }</script>',
    '<script>self[key](url)</script>',
    '<script is:inline>window.fetch(url)</script>',
  ]
  const issues = checkOutboundFetch('src/pages/new.astro', page.join('\n'))
  assert.deepEqual(
    issues.map((issue) => issue.split(':')[1]),
    ['2', '6', '7', '9', '10']
  )
})

test('limits internal forwarding to the actual handler path, receiver and original arguments', () => {
  const forward = `export default {
    fetch(request, env, context) {
      return astro.fetch(request, env, context)
    }
  }`
  assert.deepEqual(checkOutboundFetch('worker/index.ts', forward), [])
  assert.equal(checkOutboundFetch('worker/index.ts', forward.replace('fetch(request', 'other(request')).length, 1)
  assert.equal(checkOutboundFetch('worker/other.ts', forward).length, 1)
  assert.equal(checkOutboundFetch('worker/index.ts', forward.replace('astro.', 'globalThis.')).length, 1)
  assert.equal(
    checkOutboundFetch('worker/index.ts', forward.replace('astro.fetch(request', 'astro.fetch(url')).length,
    1
  )
})

test('checks the destination, binding, owner, method and count even in an authorized module', () => {
  const file = 'src/lib/track.ts'
  const source = `const endpoint = '/api/visits'
  function send() {
    fetch(endpoint, { method: 'POST' })
  }`
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const modified of [
    source.replace('/api/visits', '//other.test'),
    source.replace('const endpoint', 'let endpoint'),
    source.replace('send()', 'send(endpoint)'),
    source.replace('send()', 'other()'),
    source.replace('POST', 'PATCH'),
    source.replace('fetch(', 'window[key]('),
    source.replace('fetch(', 'window["fetch"]('),
    source.replace("method: 'POST'", "method: 'POST', method: 'DELETE'"),
    source.replace("method: 'POST'", "method: 'POST', __proto__: options"),
    source.replace("{ method: 'POST' }", 'options'),
    source.replace("method: 'POST'", "method: 'POST', ...options"),
    source.replace("method: 'POST'", "method: 'POST', [key]: value"),
    source.replace('fetch(', "fetch(endpoint, { method: 'POST' }); fetch("),
    source + '\nfetch(url)',
  ]) {
    assert.equal(checkOutboundFetch(file, modified).length, 1, modified)
  }
})

test('recognizes the score query and rejects a different template or a different API', () => {
  const file = 'src/features/explore/scores.tsx'
  const source = [
    'function Scores({game}) {',
    'useEffect(() => fetch(`/api/scores?game=${game}`, {signal}))',
    'function send() {',
    "  fetch('/api/scores', {method: 'POST'})",
    '}',
    '}',
  ].join('\n')
  assert.deepEqual(checkOutboundFetch(file, source), [])
  assert.equal(checkOutboundFetch(file, source.replace('?game=', '?other=')).length, 1)
  assert.equal(checkOutboundFetch(file, source.replace("'/api/scores'", "'/api/contact'")).length, 1)
})

test('restricts CV downloads to the locale helper and Turnstile verification to the provider', () => {
  const cvFile = 'worker/modules/cv.ts'
  const cv = `import { getCvSourceUrl } from '@/lib/cv'
  function sendCv(lang) {
    return fetch(getCvSourceUrl(lang))
  }`
  assert.deepEqual(checkOutboundFetch(cvFile, cv), [])
  assert.equal(checkOutboundFetch(cvFile, cv.replace('getCvSourceUrl(lang)', 'userUrl')).length, 1)
  assert.equal(checkOutboundFetch(cvFile, cv.replace('@/lib/cv', './other')).length, 1)
  const file = 'worker/lib/turnstile.ts'
  const source = `function verifyTurnstile() {
    return fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000) })
  }`
  assert.deepEqual(checkOutboundFetch(file, source), [])
  assert.equal(checkOutboundFetch(file, source.replace('error', 'follow')).length, 1)
  assert.equal(checkOutboundFetch(file, source.replace('10_000', '60_000')).length, 1)
  assert.equal(checkOutboundFetch(file, source.replace('/v0/', '/v1/')).length, 1)
  assert.equal(checkOutboundFetch(file, source.replace('POST', 'GET')).length, 1)
})

test('only sends mail to Resend over POST with redirects disabled and a timeout', () => {
  const file = 'worker/modules/contact.ts'
  const source = [
    'async function sendViaResend() {',
    "  return fetch('https://api.resend.com/emails', {method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000)})",
    '}',
  ].join('\n')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  assert.deepEqual(checkOutboundFetch(file, source.replace('10_000', '10000')), [])

  for (const modified of [
    source.replace('/emails', '/domains'),
    source.replace('POST', 'GET'),
    source.replace('manual', 'follow'),
    source.replace('manual', 'error'),
    source.replace('10_000', '90_000'),
    source.replace("redirect: 'manual',", ''),
    source.replace('signal: AbortSignal.timeout(10_000)', 'signal: input'),
    source.replace('sendViaResend', 'sendContact'),
  ]) {
    assert.equal(checkOutboundFetch(file, modified).length, 1)
  }
})
