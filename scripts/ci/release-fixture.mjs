import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { test } from 'node:test'

const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

const [runner, ...script] = scripts.deploy.split(' ')
assert.equal(runner, 'node')

// Even the real CLI entry point has no network, writes, credentials or subprocess permissions.
function invoke(args, env, setup) {
  const options = ['--permission', '--allow-fs-read=.']

  if (setup) {
    options.push('--experimental-test-module-mocks', '--import', 'data:text/javascript,' + encodeURIComponent(setup))
  }

  const result = spawnSync(process.execPath, [...options, ...script, ...args], { encoding: 'utf8', env, timeout: 5000 })
  assert.ifError(result.error)

  return result
}

/** A staged release must reject dry-run arguments before reading Git or calling Cloudflare. */
export function rejectOptions(args, env = {}, reason = /--dry-run/u) {
  const result = invoke(args, env)
  assert.equal(result.status, 1)
  assert.equal(result.stdout, '')
  assert.match(result.stderr, reason)
}

/** Production-only sites exercise the actual CLI with site-specific provider doubles. */
export function dryRunCases(setup) {
  if (!setup) {
    throw new Error('Missing isolated deployment fixture')
  }

  // npm consumes options before the separator and exports them to the child instead.
  for (const { args, env } of [
    { args: ['--dry-run'], env: {} },
    { args: [], env: { npm_config_dry_run: 'true' } },
    { args: [], env: { NPM_CONFIG_DRY_RUN: 'true' } },
  ]) {
    test(`the package CLI only deploys in dry-run mode for ${args[0] ?? Object.keys(env)[0]}`, () => {
      const result = invoke(args, env, setup)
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
      const result = invoke([], env, setup)
      assert.equal(result.status, 1)
      assert.equal(result.stdout, '')
      assert.match(result.stderr, /--dry-run/u)
    }
  })
}
