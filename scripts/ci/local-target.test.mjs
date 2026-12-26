import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { test } from 'node:test'

const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

function rejectOption(command, args) {
  const [runner, ...script] = scripts[command].split(' ')
  assert.equal(runner, 'node')
  const result = spawnSync(process.execPath, ['--permission', '--allow-fs-read=.', ...script, ...args], {
    encoding: 'utf8',
    env: {},
    timeout: 5000,
  })
  assert.ifError(result.error)
  assert.equal(result.status, 1)
  assert.match(result.stderr, /takes no arguments|Duplicate option|Unknown option|Unexpected argument/u)
}

test('the local migration command rejects target overrides before calling Cloudflare', () => {
  rejectOption('db:migrate:local', ['--target', 'production'])
  rejectOption('db:migrate:local', ['--remote'])
})

test('a misspelled dry run cannot start a real deployment', () => {
  rejectOption('deploy', ['--dryrun'])
})

test('Vitest and all of its projects ignore local environment files', async () => {
  const { default: config } = await import('../../vitest.config.ts')
  assert.equal(config.envDir, false)
  assert.equal(config.test.allowOnly, false)

  for (const project of config.test.projects ?? []) {
    const inherited = project.extends === true ? config.envDir : undefined
    assert.equal(project.envDir ?? inherited, false, project.test.name)
  }
})

if (scripts.typegen.includes('astro sync')) {
  test('Playwright rejects invalid ports before creating a server command', () => {
    const result = spawnSync(process.execPath, ['--input-type=module', '--eval', "import './playwright.config.ts'"], {
      encoding: 'utf8',
      env: { E2E_PORT: '8790 --host' },
      timeout: 10_000,
    })
    assert.ifError(result.error)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /Invalid E2E_PORT/u)
  })
}
