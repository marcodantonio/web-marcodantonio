import assert from 'node:assert/strict'
import { test } from 'node:test'
import { developmentPort, releaseOptions } from './web-options.mjs'

test('dev preserves native defaults and accepts one TCP port', () => {
  assert.equal(developmentPort([]), undefined)
  assert.equal(developmentPort(['--port=8787']), 8787)

  for (const value of ['0', '65536', '1e3', '8.5', '-1', ' 80']) {
    assert.throws(() => developmentPort(['--port', value]))
  }

  assert.throws(() => developmentPort(['--port=1', '--port=2']))
})

test('production is the only implicit target for a single environment', () => {
  assert.equal(releaseOptions([], false, {}).target, 'production')
  assert.equal(releaseOptions(['--target', 'production', '--dry-run'], false, {}).dryRun, true)
  assert.throws(() => releaseOptions(['--target=staging'], false, {}))
  assert.throws(() => releaseOptions(['--target=production', '--target=production'], false, {}))
  assert.throws(() => releaseOptions([], false, { npm_config_target: 'staging' }))
  assert.throws(() => releaseOptions(['--stripe-import-tree=x'], false, {}))
})

test('two environments require a target and reject unsupported dry runs', () => {
  assert.equal(releaseOptions(['--target=staging'], true, {}).target, 'staging')
  assert.throws(() => releaseOptions([], true, {}))
  assert.throws(() => releaseOptions(['--target=production', '--dry-run'], true, {}))
  assert.throws(() => releaseOptions(['--target=production'], true, { npm_config_dry_run: 'true' }))
})
