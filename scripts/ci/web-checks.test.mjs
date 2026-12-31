import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { withSharedThresholds } from '../../config/shared-coverage.ts'
import { checkPlan, requireCoverage, verifyWiring } from './web-checks.mjs'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const { name, scripts } = manifest
const policy = JSON.parse(readFileSync('scripts/ci/coverage-policy.json', 'utf8'))

test('keeps the complete local pipeline and the project-specific sequence', () => {
  verifyWiring(name, scripts, readFileSync('.githooks/pre-push', 'utf8'))
  assert.throws(() => verifyWiring(name, { ...scripts, 'verify:local': 'npm run check' }, 'npm run verify:local'))
  assert.throws(() => verifyWiring(name, scripts, 'npm run check'))
  assert.throws(() => verifyWiring('portfolio', scripts, '# npm run verify:local'))
  assert.throws(() => verifyWiring('web', scripts, 'npm run verify:local'))
  verifyWiring('web', scripts, 'cd web && npm run verify:local')
  assert.throws(() => checkPlan('unknown', 'types'))
  assert.throws(() => checkPlan(name, 'deploy'))
  assert.deepEqual(checkPlan('aircheck-saas', 'project'), [
    ['npm', 'd1:baseline:verify'],
    ['npm', 'dashboard:api:contracts:check'],
    ['npm', 'ai:orchestrator:test'],
  ])
  assert.deepEqual(checkPlan('ameliepetrillo', 'project'), [['npm', 'ai:orchestrator:test']])
  assert.deepEqual(checkPlan('aircheck-saas', 'wiring'), [
    ['scripts/ci/check-verification-wiring.mjs'],
    ['scripts/ci/check-public-test-wiring.mjs'],
  ])
  assert.equal(checkPlan('web', 'wiring').length, 0)
})

test('keeps both TypeScript projects and application checks for every site', () => {
  for (const project of ['ameliepetrillo', 'aircheck-saas', 'portfolio', 'web']) {
    const extended = ['ameliepetrillo', 'aircheck-saas'].includes(project)
    const compiler = ['node_modules/@typescript/native/bin/tsc', '--noEmit', '-p']
    const expected = ['tsconfig.json', 'tsconfig.worker.json']

    if (project === 'ameliepetrillo') {
      expected.push('tsconfig.node.json')
    }

    assert.deepEqual(
      checkPlan(project, 'types'),
      expected.map((file) => [...compiler, file])
    )
    assert.deepEqual(checkPlan(project, 'types-tooling'), [[...compiler, 'tsconfig.tooling.json']])
    assert.deepEqual(checkPlan(project, 'types-tests'), [
      [...compiler, 'tsconfig.test.json'],
      [...compiler, 'tsconfig.e2e.json'],
      ['scripts/ci/check-test-typecheck-coverage.mjs'],
    ])

    for (const scope of ['server', 'ui', 'docs']) {
      const tasks = checkPlan(project, scope)
      assert.equal(tasks.length, extended ? 2 : 1)
      assert.deepEqual(
        tasks[0],
        scope === 'docs' ? ['scripts/ci/check-docs.mjs'] : ['scripts/ci/source-boundaries.mjs', scope]
      )
    }
  }

  assert.deepEqual(checkPlan('aircheck-saas', 'server')[1], ['scripts/audit-server-boundary.mjs', '--check'])
  assert.deepEqual(checkPlan('ameliepetrillo', 'server')[1], ['scripts/audit-server-boundary.mjs'])
  assert.deepEqual(checkPlan('portfolio', 'migrate-local'), [['scripts/cf.mjs']])
  assert.deepEqual(checkPlan('web', 'migrate-local'), [['scripts/cf.mjs']])
  assert.deepEqual(checkPlan('aircheck-saas', 'migrate-local'), [['scripts/ci/d1.mjs', 'migrate', '--target', 'local']])
  assert.deepEqual(checkPlan('ameliepetrillo', 'migrate-local'), [['scripts/local-database.mjs', 'migrate']])
})

test('keeps progressive floors with full coverage on every common module', () => {
  const thresholds = withSharedThresholds(policy.coverage.thresholds)
  assert.throws(() => requireCoverage(policy.coverage.thresholds), /coverage/u)
  assert.throws(() => requireCoverage({ ...thresholds, 'src/lib/browser-navigation.ts': undefined }), /coverage/u)
  requireCoverage(thresholds)

  for (const metric of ['statements', 'branches', 'functions', 'lines']) {
    const base = thresholds[metric]
    const workerBase = thresholds['worker/**/*.ts'][metric]

    // A policy without aggregate limits only reports them.
    for (const lower of base === undefined ? [] : [0, -1, 101, Number.NaN, undefined, base - 0.01]) {
      assert.throws(() => requireCoverage({ ...thresholds, [metric]: lower }), /coverage/u)
    }

    for (const lower of [0, -1, 101, Number.NaN, undefined, workerBase - 0.01]) {
      const worker = { ...thresholds['worker/**/*.ts'], [metric]: lower }
      assert.throws(() => requireCoverage({ ...thresholds, 'worker/**/*.ts': worker }), /coverage/u)
    }

    requireCoverage({ ...thresholds, [metric]: 100 })
    requireCoverage({ ...thresholds, 'worker/**/*.ts': { ...thresholds['worker/**/*.ts'], [metric]: 100 } })

    for (const file of Object.keys(thresholds).filter((key) => key.endsWith('.ts') && !key.includes('*'))) {
      assert.throws(
        () => requireCoverage({ ...thresholds, [file]: { ...thresholds[file], [metric]: 99 } }),
        /coverage/u
      )
    }
  }

  assert.throws(() => requireCoverage({}), /coverage/u)
})

test('rejects decreases from a previous release even when the new value is a valid percentage', () => {
  const values = { statements: 91, lines: 92, branches: 85, functions: 90 }
  const floor = { ...values, 'worker/**/*.ts': { ...values, lines: 98 } }
  const thresholds = withSharedThresholds(floor)
  requireCoverage(thresholds, floor)
  assert.throws(() => requireCoverage({ ...thresholds, branches: 84 }, floor), /coverage/u)
  const file = { 'worker/lib/example.ts': values }
  requireCoverage({ ...thresholds, ...file }, { ...floor, ...file })
  assert.throws(() => requireCoverage(thresholds, { ...floor, ...file }), /example/u)
  const worker = { ...floor['worker/**/*.ts'], lines: 97 }
  assert.throws(() => requireCoverage({ ...thresholds, 'worker/**/*.ts': worker }, floor), /coverage/u)
})
