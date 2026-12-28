import assert from 'node:assert/strict'
import { test } from 'node:test'
import { releaseSteps } from './release-steps.mjs'

const production = { target: 'production', dryRun: false }
const tree = 'a'.repeat(40)
const staged = { target: 'staging', dryRun: false, mode: 'staging', tree }

function observe(stop) {
  const calls = []

  function record(name) {
    calls.push(name)

    if (name === stop) {
      throw new Error('Failure at ' + name)
    }
  }

  return {
    calls,
    preflight: () => record('bookmark'),
    prepare: () => record('prepare'),
    migrate: (target) => record('migrate ' + target),
    verify: () => record('verify'),
    runCf: (args, options) => {
      assert.equal(options.stdio, 'inherit')
      assert.equal(options.timeoutMs, 300_000)
      record(args.join(' '))
    },
    check: () => record('probe'),
  }
}

function run(options, actions, stagedSite) {
  for (const step of releaseSteps(options, actions, stagedSite)) {
    step()
  }
}

test('a dry run verifies without taking a bookmark, preparing, migrating or probing', () => {
  const actions = observe()
  run({ ...production, dryRun: true }, actions, false)
  assert.deepEqual(actions.calls, ['verify', 'deploy --no-provision --dry-run'])
})

test('rejects inconsistent targets, tags, options and missing release actions before any work', () => {
  for (const [options, stagedSite] of [
    [staged, false],
    [staged, 'false'],
    [{ ...production, target: 'staging' }, false],
    [{ ...production, dryRun: undefined }, false],
    [production, true],
    [{ ...staged, tree: '' }, true],
    [{ ...staged, dryRun: true }, true],
    [{ ...staged, mode: 'production' }, true],
    [{ ...staged, stripeImportTree: tree }, true],
    [{ ...production, mode: 'production-stripe-migration', tree }, true],
    [{ ...production, mode: 'production-stripe-migration', tree, stripeImportTree: 'b'.repeat(40) }, true],
  ]) {
    const actions = observe()
    assert.throws(() => run(options, actions, stagedSite))
    assert.deepEqual(actions.calls, [])
  }

  for (const key of ['preflight', 'prepare', 'migrate', 'verify', 'runCf', 'check']) {
    const actions = observe()
    delete actions[key]
    assert.throws(() => run(staged, actions, true))
    assert.deepEqual(actions.calls, [])
  }
})

test('a production import requires its exact tree and the staged release policy', () => {
  const options = { ...production, mode: 'production-stripe-migration', tree, stripeImportTree: tree }
  const actions = observe()
  assert.throws(() => run(options, actions, false))
  assert.deepEqual(actions.calls, [])
  run(options, actions, true)
  assert.equal(actions.calls.at(-2), 'deploy --mode production-stripe-migration --no-provision --tag ' + tree)
})

test('a staged release preserves recovery, provisioning, migration and probe order and stops on failure', () => {
  const order = [
    'bookmark',
    'prepare',
    'migrate staging',
    'verify',
    'deploy --mode staging --no-provision --tag ' + tree,
    'probe',
  ]
  const actions = observe()
  run(staged, actions, true)
  assert.deepEqual(actions.calls, order)

  for (const [index, name] of order.entries()) {
    const failing = observe(name)
    assert.throws(() => run(staged, failing, true), /Failure at/u)
    assert.deepEqual(failing.calls, order.slice(0, index + 1))
  }
})
