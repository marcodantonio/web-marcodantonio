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

test('an npm-consumed port cannot silently start a different local server', () => {
  for (const args of [[], ['--port=8787']]) {
    assert.throws(() => developmentPort(args, { NPM_CONFIG_PORT: '8888' }), /--port/u)
  }
})

test('ambiguous npm dry-run spellings cannot fall through to a real release', () => {
  for (const key of ['npm_config_dry-run', 'NPM_CONFIG_DRY__RUN', 'npm_config_dryrun']) {
    assert.throws(() => releaseOptions([], false, { [key]: 'true' }), /dry-run/u)
  }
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

test('retired import options cannot change a standard production release', () => {
  const tree = 'a'.repeat(40)
  const args = ['--target', 'production']

  for (const staged of [false, true]) {
    assert.throws(() => releaseOptions([...args, '--stripe-import-tree', tree], staged, {}))
    assert.throws(() => releaseOptions(args, staged, { npm_config_stripe_import_tree: tree }))
    assert.deepEqual(releaseOptions(args, staged, {}), { target: 'production', dryRun: false })
  }
})
