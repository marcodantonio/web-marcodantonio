import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { test } from 'node:test'
import { targets } from './d1-bindings.mjs'
import { publish } from './publish.mjs'

const staged = Object.hasOwn(targets, 'staging')
const tree = 'a'.repeat(40)
const productionArgs = staged ? ['--target', 'production'] : []
const command = staged
  ? ['deploy', '--mode', 'production', '--no-provision', '--tag', tree]
  : ['deploy', '--no-provision']

function site(actions) {
  return staged ? ({ target }) => ({ mode: target, tree, actions }) : actions
}

function observed() {
  const calls = []

  return {
    calls,
    preflight: () => calls.push('preflight'),
    verify: () => calls.push('verify'),
    prepare: () => calls.push('prepare'),
    migrate: (target) => calls.push(target),
    runCf: (args) => calls.push(args),
    check: () => calls.push('check'),
  }
}

test('dry runs validate the build without syncing external inputs, migrating D1 or calling live routes', async () => {
  const actions = observed()

  if (staged) {
    await assert.rejects(publish([...productionArgs, '--dry-run'], site(actions)), /dry-run/u)
    assert.deepEqual(actions.calls, [])

    return
  }

  await publish(['--dry-run'], actions)
  assert.deepEqual(actions.calls, ['verify', ['deploy', '--no-provision', '--dry-run']])
})

test('an unsupported deployment option fails before any operation', async () => {
  for (const args of [
    ['--dryrun'],
    ['staging'],
    ['--target', 'local'],
    [...productionArgs, '--stripe-import-tree', tree],
    staged ? [] : ['--target', 'staging'],
  ]) {
    const actions = observed()
    await assert.rejects(publish(args, site(actions)))
    assert.deepEqual(actions.calls, [])
  }
})

test('production prepares the site, migrates, deploys and verifies it in order', async () => {
  const actions = observed()
  await publish(productionArgs, site(actions))
  assert.deepEqual(actions.calls, ['preflight', 'prepare', 'production', 'verify', command, 'check'])
})

test('a failed migration stops the release', async () => {
  const actions = observed()
  actions.migrate = () => {
    throw new Error('D1 did not migrate')
  }

  await assert.rejects(publish(productionArgs, site(actions)), /D1 did not migrate/u)
  assert.deepEqual(actions.calls, ['preflight', 'prepare'])
})

test('uses the supplied deployment environment only for the CLI and waits for it', async () => {
  const actions = observed()
  actions.env = { SITE_URL: 'https://example.test' }
  actions.runCf = async (args, options) => {
    await Promise.resolve()
    assert.ok(options.env === actions.env)
    actions.calls.push(args)
  }

  await publish(['--target', 'production'], site(actions))
  assert.deepEqual(actions.calls, ['preflight', 'prepare', 'production', 'verify', command, 'check'])
})

test('checks configuration and schema even in dry runs and forwards validated release values', async () => {
  const actions = observed()
  const env = { SITE_URL: 'https://example.test' }
  actions.validate = () => {
    actions.calls.push('config')

    return env
  }

  actions.verify = () => actions.calls.push('schema')
  actions.runCf = (args, options) => {
    assert.equal(options.env, env)
    actions.calls.push(args)
  }

  await publish(staged ? productionArgs : ['--dry-run'], site(actions))
  assert.deepEqual(
    actions.calls,
    staged
      ? ['config', 'preflight', 'prepare', 'production', 'schema', command, 'check']
      : ['config', 'schema', ['deploy', '--no-provision', '--dry-run']]
  )
})

test('a rejected asynchronous migration or verification prevents deployment and probes', async () => {
  for (const stage of ['migrate', 'verify']) {
    const actions = observed()
    actions[stage] = async () => {
      await Promise.resolve()
      throw new Error('D1 failure')
    }

    await assert.rejects(publish(productionArgs, site(actions)), /D1 failure/u)
    assert.deepEqual(
      actions.calls,
      stage === 'migrate' ? ['preflight', 'prepare'] : ['preflight', 'prepare', 'production']
    )
  }
})

test('the programmatic entry refuses extra release arguments before provider access', () => {
  const script = "import { deploy } from './scripts/ci/deploy.mjs'; deploy('production', 'a'.repeat(40))"
  const result = spawnSync(
    process.execPath,
    ['--permission', '--allow-fs-read=.', '--input-type=module', '-e', script],
    {
      env: {},
      encoding: 'utf8',
      timeout: 5000,
    }
  )
  assert.ifError(result.error)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Unexpected deployment arguments/u)
  assert.equal(result.stdout, '')
})
