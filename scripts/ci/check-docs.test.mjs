import { profile } from './site-profile.mjs'
import { checkPlan } from './web-checks.mjs'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const checker = fileURLToPath(new URL('./check-docs.mjs', import.meta.url))

/** @param {import('node:test').TestContext} t */
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'docs-audit-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  /** @param {string} path @param {string} content */
  function put(path, content) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }

  /** @param {string} folder @param {string[]} guides */
  function describe(folder, guides) {
    put(folder + 'scripts/ci/site-profile.mjs', 'export const profile = ' + JSON.stringify({ folder, guides }))
  }

  put('package.json', JSON.stringify({ name: 'fixture', scripts: { 'test:unit': 'exit 1' } }))
  describe('', ['README.md', 'AGENTS.md'])
  put('README.md', '# Guide')
  put('AGENTS.md', '# Instructions')

  return {
    describe,
    put,
    run: (folder = '') => spawnSync(process.execPath, [checker], { cwd: join(root, folder), encoding: 'utf8' }),
  }
}

test('checks current guides without executing commands or treating examples as links', (t) => {
  const { put, run } = fixture(t)
  put(
    'README.md',
    [
      '# Guide',
      'npm run test:unit -- --watch',
      '[guide](docs/a%20b.md?view=1#caff%C3%A8-test-1) [here](#guide)',
      '[id](docs/a%20b.md#custom) [external](https://example.org/x) [route](/api)',
      '`[literal](missing.md)` <!-- [old](old.md) -->',
      '~~~md',
      '[example](missing.md) npm run example',
      '~~~',
    ].join('\n')
  )
  put('docs/a b.md', '## Caffè `test`!\n## Caffè test!\n<a id="custom"></a>')
  put('docs/archive/old.md', 'npm run deleted')
  put('docs/REPO_AUDIT.md', 'npm run retired')
  const result = run()
  assert.equal(result.status, 0, result.stderr)
})

test('reports every broken reference with its source line and exits unsuccessfully', (t) => {
  const { put, run } = fixture(t)
  put('README.md', '# Guide\n[bad](#missing)\n[broken](docs/gone.md)\n![image](missing.png)')
  put('docs/sub/run.md', '```sh\nnpm run test:unit && npm run typo:check\n```\n[ref]: ../bad.md')
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /README.md:2.*#missing/u)
  assert.match(result.stderr, /README.md:3.*gone.md/u)
  assert.match(result.stderr, /README.md:4.*missing.png/u)
  assert.match(result.stderr, /docs\/sub\/run.md:2.*typo:check/u)
  assert.match(result.stderr, /docs\/sub\/run.md:4.*bad.md/u)
})

test('requires nonempty project sources even when nothing links to them', (t) => {
  const { describe, put, run } = fixture(t)
  describe('', ['README.md', 'docs/INDEX.md', 'docs/CODEBASE.md'])
  put('README.md', '   ')
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /README.md/u)
  assert.match(result.stderr, /docs\/INDEX.md/u)
  assert.match(result.stderr, /docs\/CODEBASE.md/u)
})

test('handles parenthesized paths, shell comments and npm options', (t) => {
  const { put, run } = fixture(t)
  put('docs/a(b).md', 'Heading\n=======')
  put(
    'README.md',
    [
      '[guide](docs/a(b).md#heading)',
      '```bash',
      '# npm run retired',
      'npm run --silent missing',
      '```',
      'npm --silent run wrong',
      '[bad](#npm-run-retired)',
    ].join('\n')
  )
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /README.md:4.*missing/u)
  assert.match(result.stderr, /README.md:6.*wrong/u)
  assert.match(result.stderr, /README.md:7.*#npm-run-retired/u)
  assert.doesNotMatch(result.stderr, /README.md:[13]:/u)
})

test('resolves parent guides against the web package in the nested project', (t) => {
  const { describe, put, run } = fixture(t)
  describe('web/', ['README.md', 'DESIGN.md', '../README.md', '../docs/TESTING.md'])
  put('web/package.json', JSON.stringify({ name: 'nested', scripts: { local: 'exit 1' } }))
  put('web/README.md', '[test](../docs/TESTING.md#test)')
  put('web/DESIGN.md', '# Design')
  put('docs/TESTING.md', '# Test\nnpm run local')
  put('docs/ARCHITECTURE.md', '# Architecture')
  put('docs/WORKFLOWS.md', '# Workflow\nnpm run removed')
  const result = run('web')
  assert.equal(result.status, 1)
  assert.match(result.stderr, /WORKFLOWS.md:2.*removed/u)
  assert.doesNotMatch(result.stderr, /TESTING|README/u)
})

test('rejects invalid escapes and links outside the checkout while accepting local files', (t) => {
  const { put, run } = fixture(t)
  put('package.json', JSON.stringify({ name: 'fixture' }))
  put(
    'README.md',
    '[file](AGENTS.md)\n[escape](../outside.md)\n[bad](%zz.md)\n[folder](docs/)\n[page](AGENTS.md#instructions)\n[again](AGENTS.md#instructions)'
  )
  put('docs/guide.md', 'npm run missing')
  const result = run()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /README.md:2.*outside/u)
  assert.match(result.stderr, /README.md:3.*%zz/u)
  assert.match(result.stderr, /guide.md:1.*missing/u)
  assert.doesNotMatch(result.stderr, /README.md:[1456]:/u)
})

test('the package runs the documentation audit alongside its existing gates', () => {
  const manifest = new URL('../../package.json', import.meta.url)
  const { scripts } = JSON.parse(readFileSync(manifest, 'utf8'))
  /** @type {string[]} */
  const steps = scripts['verify:docs'].split(/\s*&&\s*/u)
  const required = ['node scripts/ci/web-checks.mjs docs', 'git diff --check', 'git diff --cached --check']
  const jobs = checkPlan(profile, 'docs')
  assert.deepEqual(jobs, [['scripts/ci/check-docs.mjs'], ...profile.checks.docs])

  for (const step of required) {
    assert.equal(steps.filter((entry) => entry === step).length, 1, step)
  }

  assert.ok(scripts.check.split(/\s*&&\s*/u).includes('npm run verify:docs'))
})
