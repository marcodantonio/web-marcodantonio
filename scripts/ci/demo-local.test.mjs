import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { demoOptions, demoOrigin, withDemoState } from './demo-local.mjs'

test('the demo has no target, credentials, database or host override', () => {
  for (const args of [['--remote'], ['--host', '0.0.0.0'], ['--persist-to', '.'], ['--port', '80']]) {
    assert.throws(() => demoOptions(args))
  }

  assert.deepEqual(demoOptions(['--port=18081']), { host: '127.0.0.1', port: 18081 })
})

test('the browser URL can use localhost without exposing the listener on other interfaces', () => {
  const options = demoOptions(['--port=18081'])
  assert.equal(demoOrigin(options), 'http://127.0.0.1:18081')
  assert.equal(demoOrigin(options, 'localhost'), 'http://localhost:18081')
  assert.throws(() => demoOrigin(options, 'external.invalid'), /loopback/u)
  assert.throws(() => demoOrigin({ ...options, host: '0.0.0.0' }), /loopback/u)
})

test('independent demo launches remove only their own temporary state, even on failure', async () => {
  let first
  let second
  await withDemoState(async (outer) => {
    first = outer
    await assert.rejects(
      withDemoState(async (inner) => {
        second = inner
        assert.notEqual(outer, inner)
        assert.ok(existsSync(inner))
        throw new Error('startup failed')
      }),
      /startup failed/u
    )
    assert.ok(existsSync(first))
    assert.equal(existsSync(second), false)
  })
  assert.equal(existsSync(first), false)
})
