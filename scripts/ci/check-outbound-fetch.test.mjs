import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

test('restricts CV downloads to the locale helper', () => {
  const cvFile = 'worker/modules/cv.ts'
  const cv = `import { getCvSourceUrl } from '@/lib/cv'
  function sendCv(lang) {
    return fetch(getCvSourceUrl(lang))
  }`
  assert.deepEqual(checkOutboundFetch(cvFile, cv), [])
  assert.equal(checkOutboundFetch(cvFile, cv.replace('getCvSourceUrl(lang)', 'userUrl')).length, 1)
  assert.equal(checkOutboundFetch(cvFile, cv.replace('@/lib/cv', './other')).length, 1)
})

test('only accepts the shared JSON request with the fixed Turnstile transport', () => {
  const file = 'worker/lib/turnstile.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const [before, after] of [
    ['./turnstile-request', './other'],
    ['verifyTurnstile(', 'other('],
    ["'json'", "'form'"],
    ['fetch(url,', 'fetch(other,'],
    ['...init,', '...other,'],
    ['...init,', "...init, method: 'GET',"],
    ['...init,', '...init, ...options,'],
    ['const res = await', "init.method = 'GET'; const res = await"],
    ["'error'", "'follow'"],
    ['10_000', '60_000'],
  ]) {
    const changed = source.replace(before, after)
    assert.notEqual(changed, source, before)
    assert.ok(checkOutboundFetch(file, changed).length > 0, after)
  }
})

test('rejects direct Resend calls outside the mail contract', () => {
  const file = 'worker/modules/contact.ts'
  const source = [
    'async function sendViaResend() {',
    "  return fetch('https://api.resend.com/emails', {method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000)})",
    '}',
  ].join('\n')
  assert.equal(checkOutboundFetch(file, source).length, 1)
})

test('confines the Resend callback to the imported mail contract', () => {
  const file = 'worker/modules/contact.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  assert.deepEqual(checkOutboundFetch(file, source.replace('10_000', '10000')), [])

  for (const [before, after] of [
    ['./mail-contract', './other'],
    ['submitMail(letter,', 'other(letter,'],
    ["mode: 'resend'", "mode: 'resend', ...extra"],
    ['/emails', '/domains'],
    ["redirect: 'manual'", "redirect: 'error'"],
    ["redirect: 'manual',", ''],
    ['signal: AbortSignal.timeout(10_000)', 'signal: input'],
    ['JSON.stringify(payload)', 'JSON.stringify(other)'],
    ['sendViaResend(', 'other('],
    ["mode: 'resend'", "mode: 'other'"],
    ['send: async', 'other: async'],
    ['api.resend.com', 'remote.test'],
    ["method: 'POST'", "method: 'GET'"],
    ["redirect: 'manual'", "redirect: 'follow'"],
    ['10_000', '60_000'],
    ['JSON.stringify(payload)', 'other'],
  ]) {
    const changed = source.replace(before, after)
    assert.notEqual(changed, source, before)
    assert.ok(checkOutboundFetch(file, changed).length > 0, after)
  }
})

test('pins both Siteverify encodings and rejects request overrides', () => {
  const file = 'worker/lib/turnstile-request.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const [before, after] of [
    ['challenges.cloudflare.com', 'remote.test'],
    ['const url', 'let url'],
    ['siteverifyRequest(', 'other('],
    ["method: 'POST'", "method: 'GET'"],
    ["method: 'POST'", "method: 'POST', ...options"],
    ["method: 'POST'", "method: 'POST', [key]: value"],
    ["method: 'POST'", "method: 'POST', redirect: 'follow'"],
    ["method: 'POST'", "method: 'POST', signal: input.signal"],
    ["body.append('response', response)", "body.append('response', other)"],
    ["method: 'POST',\n      headers", "method: 'GET', headers"],
    ['headers:', '...other, headers:'],
    ['application/json', 'text/plain'],
    ['JSON.stringify(fields)', 'input.body'],
    ['remoteip: format.remoteip', 'remoteip: input.address'],
    ['url, init:', 'url: other, init:'],
    ['url,\n    init:', 'url: other, init:'],
  ]) {
    const changed = source.replace(before, after)
    assert.notEqual(changed, source, before)
    assert.ok(checkOutboundFetch(file, changed).length > 0, after)
  }
})
