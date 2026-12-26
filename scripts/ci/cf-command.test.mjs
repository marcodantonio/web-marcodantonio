import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
import { test } from 'node:test'
import { runCf } from './cf-command.mjs'

function mockCli(t, result) {
  const mock = t.mock.method(childProcess, 'spawnSync', () => result)
  syncBuiltinESMExports()
  t.after(() => {
    mock.mock.restore()
    syncBuiltinESMExports()
  })

  return mock
}

test('runs the local cf with a deadline, preserves input and resolves conflicting color flags', (t) => {
  const command = mockCli(t, { status: 0, stdout: 'result' })
  const env = { FORCE_COLOR: '1', EXAMPLE: 'ok' }
  assert.equal(runCf(['d1', 'raw'], { env, input: 'batch' }), 'result')
  const [name, args, options] = command.mock.calls[0].arguments
  assert.equal(name, 'npx')
  assert.deepEqual(args, ['cf', 'd1', 'raw'])
  assert.equal(options.input, 'batch')
  assert.equal(options.timeout, 120_000)
  assert.equal(options.env.EXAMPLE, 'ok')
  assert.equal(options.env.CF_SEND_TELEMETRY, 'false')
  assert.equal(options.env.NO_COLOR, '1')
  assert.ok(!Object.hasOwn(options.env, 'FORCE_COLOR'))
  assert.equal(env.FORCE_COLOR, '1')
})

test('keeps timeouts identifiable and omits command input and output from failure messages', (t) => {
  const result = { status: null, error: { code: 'ETIMEDOUT' }, stderr: 'private value', stdout: 'personal data' }
  mockCli(t, result)
  const args = ['d1', 'raw', '--sql=private']
  assert.throws(() => runCf(args, { label: 'D1 check', timeoutMs: 42 }), { message: 'D1 check timed out after 42ms' })
  result.status = 1
  delete result.error
  assert.throws(() => runCf(args), { message: 'cf d1 raw failed with exit code 1' })
})

test('preserves long-running development and interactive commands', (t) => {
  const command = mockCli(t, { status: 0, stdout: null })
  assert.equal(runCf(['dev'], { stdio: 'inherit' }), '')
  assert.equal(command.mock.calls[0].arguments[2].timeout, 0)
  assert.equal(command.mock.calls[0].arguments[2].stdio, 'inherit')
  runCf(['login'], { timeoutMs: 0 })
  assert.equal(command.mock.calls[1].arguments[2].timeout, 0)
})
