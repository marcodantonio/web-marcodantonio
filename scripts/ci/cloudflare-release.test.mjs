import assert from 'node:assert/strict'
import { test } from 'node:test'
import { preflight, deployArgs, previewsDisabled } from './cloudflare-release.mjs'
import { targets } from '../backup.mjs'

const production = () => ({ name: 'site', id: 'abcdef01-1234-4234-8234-123456789012' })

test('local preflight and backup resolve the same configured databases', () => {
  for (const [target, resolve] of Object.entries(targets)) {
    assert.deepEqual(preflight(targets, target), resolve())
  }
})

test('rejects unknown, unavailable, unsafe and aliased D1 targets', () => {
  for (const name of ['local', 'constructor', 'staging', '']) assert.throws(() => preflight({ production }, name))
  for (const db of [
    { ...production(), name: '../site' },
    { ...production(), id: 'invalid' },
  ]) {
    assert.throws(() => preflight({ production: () => db }, 'production'))
  }

  assert.throws(() =>
    preflight({ production, staging: () => ({ ...production(), id: production().id.toUpperCase() }) }, 'staging')
  )
})

test('both release directions reject shared D1 names or UUIDs before remote work', () => {
  const distinct = { name: 'site-staging', id: 'abcdef02-1234-4234-8234-123456789012' }

  for (const target of ['production', 'staging']) {
    for (const alias of [{ name: production().name }, { id: production().id.toUpperCase() }]) {
      const staging = () => ({ ...distinct, ...alias })
      assert.throws(() => preflight({ production, staging }, target), /distinct D1 databases/u)
    }

    const binding = preflight({ production, staging: () => distinct }, target)
    assert.deepEqual(binding, target === 'production' ? production() : distinct)
  }
})

test('deploy never provisions resources and tagged releases cannot dry run', () => {
  assert.deepEqual(deployArgs(false), ['deploy', '--no-provision'])
  assert.deepEqual(deployArgs(true), ['deploy', '--no-provision', '--dry-run'])
  assert.deepEqual(deployArgs(false, 'staging', 'tree'), [
    'deploy',
    '--mode',
    'staging',
    '--no-provision',
    '--tag',
    'tree',
  ])
  assert.throws(() => deployArgs(true, 'production', 'tree'))
  assert.throws(() => deployArgs(false, 'staging'))
})

test('both public preview settings must be explicitly disabled', () => {
  assert.equal(previewsDisabled({ workersDev: false, previewUrls: false }), true)

  for (const flag of [undefined, true, 'false']) {
    assert.equal(previewsDisabled({ workersDev: flag, previewUrls: false }), false)
    assert.equal(previewsDisabled({ workersDev: false, previewUrls: flag }), false)
  }
})
