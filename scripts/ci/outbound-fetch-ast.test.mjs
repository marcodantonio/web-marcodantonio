import assert from 'node:assert/strict'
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
