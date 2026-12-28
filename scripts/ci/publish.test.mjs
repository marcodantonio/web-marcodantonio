import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publish } from './publish.mjs'

function observed() {
  const calls = []

  return {
    calls,
    prepare: () => calls.push('prepare'),
    migrate: (target) => calls.push(target),
    runCf: (args) => calls.push(args),
    check: () => calls.push('check'),
  }
}

test('dry runs validate the build without syncing external inputs, migrating D1 or calling live routes', async () => {
  const actions = observed()
  await publish(['--dry-run'], actions)
  assert.deepEqual(actions.calls, [['deploy', '--no-provision', '--dry-run']])
})

test('an unsupported deployment option fails before any operation', async () => {
  for (const args of [['--dryrun'], ['staging'], ['--target', 'staging']]) {
    const actions = observed()
    await assert.rejects(publish(args, actions))
    assert.deepEqual(actions.calls, [])
  }
})

test('production prepares the site, migrates, deploys and verifies it in order', async () => {
  const actions = observed()
  await publish([], actions)
  assert.deepEqual(actions.calls, ['prepare', 'production', ['deploy', '--no-provision'], 'check'])
})

test('a failed migration stops the release', async () => {
  const actions = observed()
  actions.migrate = () => {
    throw new Error('D1 did not migrate')
  }

  await assert.rejects(publish([], actions), /D1 did not migrate/u)
  assert.deepEqual(actions.calls, ['prepare'])
})

test('uses the supplied deployment environment only for the CLI and waits for it', async () => {
  const actions = observed()
  actions.env = { SITE_URL: 'https://example.test' }
  actions.runCf = async (args, options) => {
    await Promise.resolve()
    assert.ok(options.env === actions.env)
    actions.calls.push(args)
  }

  await publish(['--target', 'production'], actions)
  assert.deepEqual(actions.calls, ['prepare', 'production', ['deploy', '--no-provision'], 'check'])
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

  await publish(['--dry-run'], actions)
  assert.deepEqual(actions.calls, ['config', 'schema', ['deploy', '--no-provision', '--dry-run']])
})

test('a rejected asynchronous migration or verification prevents deployment and probes', async () => {
  for (const stage of ['migrate', 'verify']) {
    const actions = observed()
    actions[stage] = async () => {
      await Promise.resolve()
      throw new Error('D1 failure')
    }

    await assert.rejects(publish([], actions), /D1 failure/u)
    assert.deepEqual(actions.calls, stage === 'migrate' ? ['prepare'] : ['prepare', 'production'])
  }
})
