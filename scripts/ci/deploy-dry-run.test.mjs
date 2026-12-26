import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { test } from 'node:test'

const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

const [runner, ...script] = scripts.deploy.split(' ')
assert.equal(runner, 'node')

const dummyDeploy = `
  import { mock } from 'node:test'
  import { pathToFileURL } from 'node:url'
  mock.module(pathToFileURL('scripts/ci/cf-command.mjs'), {
    exports: {
      runCf(args) {
        if (args[0] !== 'deploy') {
          throw new Error('Unexpected non-deploy command')
        }

        console.log(args.join(' '))
      },
    },
  })
`

function runDeploy(args, env) {
  const options = [
    '--permission',
    '--allow-fs-read=.',
    '--experimental-test-module-mocks',
    '--import',
    'data:text/javascript,' + encodeURIComponent(dummyDeploy),
  ]
  const result = spawnSync(process.execPath, [...options, ...script, ...args], { encoding: 'utf8', env, timeout: 5000 })
  assert.ifError(result.error)

  return result
}

// npm consumes options before the separator and exports them to the child instead.
for (const { args, env } of [
  { args: ['--dry-run'], env: {} },
  { args: [], env: { npm_config_dry_run: 'true' } },
  { args: [], env: { NPM_CONFIG_DRY_RUN: 'true' } },
]) {
  test(`the package CLI only deploys in dry-run mode for ${args[0] ?? Object.keys(env)[0]}`, () => {
    const result = runDeploy(args, env)
    assert.equal(result.status, 0, result.stderr)
    const calls = result.stdout
      .trim()
      .split('\n')
      .filter((line) => line.startsWith('deploy '))
    assert.deepEqual(calls, ['deploy --no-provision --dry-run'])
  })
}

test('rejects npm dry-run typos and malformed values before any release action', () => {
  for (const env of [{ npm_config_dryrun: 'true' }, { npm_config_dry_run: 'invalid' }]) {
    const result = runDeploy([], env)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /--dry-run/u)
  }
})
