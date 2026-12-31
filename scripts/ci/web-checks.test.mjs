import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { withSharedThresholds } from '../../config/shared-coverage.ts'
import { profile } from './site-profile.mjs'
import { checkPlan, requireCoverage, verifyWiring } from './web-checks.mjs'

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
const policy = JSON.parse(readFileSync('scripts/ci/coverage-policy.json', 'utf8'))

test('keeps the complete local pipeline in every push hook', () => {
  verifyWiring(profile.folder, scripts, readFileSync('.githooks/pre-push', 'utf8'))
  assert.throws(() => verifyWiring('', { ...scripts, 'verify:local': 'npm run check' }, 'npm run verify:local'))
  assert.throws(() => verifyWiring('', scripts, 'npm run check'))
  assert.throws(() => verifyWiring('', scripts, '# npm run verify:local'))
  assert.throws(() => verifyWiring('site/', scripts, 'npm run verify:local'))
  verifyWiring('site/', scripts, 'cd site && npm run verify:local')
})

test('runs the common checks first and then the checks of the site', () => {
  const compiler = ['node_modules/@typescript/native/bin/tsc', '--noEmit', '-p']
  const site = {
    checks: { docs: [['npm', 'one']], server: [['two.mjs']], ui: [['three.mjs']], project: [['npm', 'four']] },
  }
  const typechecks = (/** @type {string[]} */ ...files) => files.map((file) => [...compiler, file])

  assert.throws(() => checkPlan(site, 'deploy'))
  assert.deepEqual(checkPlan(site, 'types'), typechecks('tsconfig.json', 'tsconfig.worker.json'))
  assert.deepEqual(checkPlan(site, 'types-tooling'), typechecks('tsconfig.tooling.json'))
  assert.deepEqual(checkPlan(site, 'types-tests'), [
    ...typechecks('tsconfig.test.json', 'tsconfig.e2e.json'),
    ['scripts/ci/check-test-typecheck-coverage.mjs'],
  ])
  assert.deepEqual(checkPlan(site, 'docs'), [['scripts/ci/check-docs.mjs'], ['npm', 'one']])
  assert.deepEqual(checkPlan(site, 'server'), [['scripts/ci/source-boundaries.mjs', 'server'], ['two.mjs']])
  assert.deepEqual(checkPlan(site, 'ui'), [['scripts/ci/source-boundaries.mjs', 'ui'], ['three.mjs']])
  assert.deepEqual(checkPlan(site, 'project'), [['npm', 'four']])
  assert.deepEqual(checkPlan(site, 'wiring'), [])
  assert.deepEqual(checkPlan(site, 'migrate-local'), [['scripts/local-database.mjs', 'migrate']])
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
