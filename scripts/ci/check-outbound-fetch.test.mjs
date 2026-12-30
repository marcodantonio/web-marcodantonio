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
  const file = 'src/lib/visit-request.ts'
  const source = readFileSync(file, 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const modified of [
    source.replace('/api/visits', '//other.test'),
    source.replace('const endpoint', 'let endpoint'),
    source.replace('requestVisits(', 'other('),
    source.replace("redirect: 'error'", "redirect: 'follow'"),
    source.replace('POST', 'PATCH'),
    source.replace('fetch(', 'window[key]('),
    source.replace('fetch(', 'window["fetch"]('),
    source.replace('method: options.method', "method: options.method, method: 'DELETE'"),
    source.replace('method: options.method', 'method: options.method, __proto__: options'),
    source.replace('method: options.method', 'method: options.other'),
    source.replace('method: options.method', 'method: options.method, ...options'),
    source.replace('method: options.method', 'method: options.method, [key]: value'),
    source.replace('fetch(', "fetch(endpoint, { method: 'POST' }); fetch("),
    source + '\nfetch(url)',
  ]) {
    assert.equal(checkOutboundFetch(file, modified).length, 1, modified)
  }
})

test('restricts score reads and submissions to the native handlers', () => {
  const file = 'src/features/explore/scores.ts'
  const source = [
    'function bindScores(section, game) {',
    "  function refresh() { return fetch('/api/scores?game=' + game, {signal}) }",
    "  run(() => fetch('/api/scores', {method: 'POST'}))",
    '}',
  ].join('\n')
  assert.deepEqual(checkOutboundFetch(file, source), [])
  assert.equal(checkOutboundFetch(file, source.replace('?game=', '?other=')).length, 1)
  assert.equal(checkOutboundFetch(file, source.replace('+ game', '+ other')).length, 1)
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
  const file = 'worker/lib/turnstile-transport.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  for (const [before, after] of [
    ['./turnstile-request', './other'],
    ['verifyTurnstile(', 'other('],
    ['idempotency_key: crypto.randomUUID()', 'idempotency_key: other'],
    ['fetch(url,', 'fetch(other,'],
    ['...init,', '...other,'],
    ['...init,', "...init, method: 'GET',"],
    ['...init,', '...init, ...options,'],
    ['const response = await', "init.method = 'GET'; const response = await"],
    ["'error'", "'follow'"],
    ['10_000', '60_000'],
  ]) {
    const changed = source.replace(before, after)
    assert.notEqual(changed, source, before)
    assert.ok(checkOutboundFetch(file, changed).length > 0, after)
  }
})

test('contact cannot use an HTTP email provider, even through the former callback', () => {
  const file = 'worker/modules/contact.ts'
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8')
  assert.deepEqual(checkOutboundFetch(file, source), [])

  const legacy = `
    import { submitResendMail } from './mail-contract'
    async function sendViaResend() {
      return submitResendMail(letter, key, async (init) => {
        return fetch('https://api.resend.com/emails', {
          method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10_000),
          headers: init.headers, body: init.body,
        })
      })
    }

  `
  const direct = `
    function deliverContact() {
      return fetch('https://remote.test')
    }

  `
  assert.equal(checkOutboundFetch(file, legacy).length, 1)
  assert.equal(checkOutboundFetch(file, direct).length, 1)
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
    ['idempotency_key: context.idempotency_key', 'idempotency_key: other'],
    ["method: 'POST',\n      headers", "method: 'GET', headers"],
    ['headers:', '...other, headers:'],
    ['application/json', 'text/plain'],
    ['JSON.stringify(fields)', 'input.body'],
    ['remoteip: context.remoteip', 'remoteip: input.address'],
    ['url,\n    init:', 'url: other, init:'],
  ]) {
    const changed = source.replace(before, after)
    assert.notEqual(changed, source, before)
    assert.ok(checkOutboundFetch(file, changed).length > 0, after)
  }
})
