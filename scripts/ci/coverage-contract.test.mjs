import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, matchesGlob, resolve } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { sharedModules } from '../../config/shared-coverage.ts'
import { coverageForRun } from '../../config/vitest-base.ts'
import CoverageReporter, { executionReport, policy, requireSharedCoverage } from './coverage-reporter.mjs'

test('a full inventory produces a private receipt with counts for every required suite', (t) => {
  const reportsDirectory = mkdtempSync(join(tmpdir(), 'vitest-proof-'))
  t.after(() => rmSync(reportsDirectory, { recursive: true, force: true }))
  const reporter = new CoverageReporter()
  reporter.onInit({ config: { root: process.cwd(), coverage: { reportsDirectory } } })
  const files = globSync(policy.include, { exclude: ['tests/e2e/**'] }).map((file) => {
    const suite = policy.suites.find(({ pattern }) => matchesGlob(file, pattern))
    assert.ok(suite)

    return {
      moduleId: resolve(file),
      project: {
        name: suite.project,
        config: {
          pool: suite.worker ? 'cloudflare-pool' : 'forks',
          browser: suite.project === 'chrome' ? { enabled: true, name: 'chromium' } : { enabled: false },
        },
      },
      state: () => 'passed',
      children: {
        allSuites: () => [],
        allTests: () => [{ result: () => ({ state: 'passed' }) }],
      },
    }
  })
  reporter.onTestRunEnd(files, [], 'passed')
  const summary = readFileSync(join(reportsDirectory, executionReport), 'utf8')

  for (const { label } of policy.suites) {
    assert.match(summary, new RegExp(label + '=[1-9]'))
  }
})

test('a Node project named chrome cannot provide browser execution evidence', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'vitest-browser-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'tests/dom/example.browser.test.ts')
  mkdirSync(join(root, 'tests/dom'), { recursive: true })
  writeFileSync(file, '')

  for (const browser of [undefined, { enabled: false, name: 'chromium' }, { enabled: true, name: 'firefox' }]) {
    const reporter = new CoverageReporter()
    reporter.onInit({ config: { root, coverage: { reportsDirectory: root } } })
    const module = { moduleId: file, project: { name: 'chrome', config: { pool: 'forks', browser } } }

    assert.throws(() => reporter.onTestRunEnd([module], [], 'passed'), /Wrong Vitest project or pool/)
    assert.equal(existsSync(join(root, executionReport)), false)
  }
})

test('each shared file needs current coverage evidence, including all of its branches', () => {
  const root = resolve('.')
  const complete = { total: 1, covered: 1 }
  const metrics = {
    statements: complete,
    functions: complete,
    lines: complete,
    branches: { total: 0, covered: 0 },
  }

  const summary = Object.fromEntries(sharedModules.map((file) => [join(root, file), metrics]))
  requireSharedCoverage(root, summary)
  const file = join(root, sharedModules[0])
  delete summary[file]
  assert.throws(() => requireSharedCoverage(root, summary), /Missing shared coverage/u)

  for (const invalid of [{ total: 2, covered: 1 }, { covered: 1 }, { total: -1, covered: -1 }]) {
    summary[file] = { ...metrics, branches: invalid }
    assert.throws(() => requireSharedCoverage(root, summary), /Incomplete branches/u)
  }

  summary[file] = { ...metrics, lines: { total: 0, covered: 0 } }
  assert.throws(() => requireSharedCoverage(root, summary), /Incomplete lines/u)
})

test('full coverage preserves the achieved site minimums as the suite grows', () => {
  const { name } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const floors = new Map([
    ['ameliepetrillo', [68.5, 61.5, 68.5, 69]],
    ['web', [89, 90, 89, 89]],
    ['portfolio', [41, 45, 45, 40.25]],
  ])
  const floor = floors.get(name)
  const { thresholds, include } = coverageForRun(['run', '--coverage'])
  assert.ok(include.includes('src/**/*.ts'))

  for (const [index, metric] of ['statements', 'branches', 'functions', 'lines'].entries()) {
    if (floor) {
      assert.ok(thresholds[metric] >= floor[index], metric)
    } else {
      // The site reports its aggregate coverage and enforces the Worker.
      assert.equal(Object.hasOwn(thresholds, metric), false)
      assert.ok(thresholds['worker/**/*.ts'][metric] >= 99)
    }
  }
})

test('only focused coverage drops thresholds and never changes the full policy', () => {
  const original = structuredClone(policy.coverage)

  const { 'worker/**/*.ts': worker, ...rest } = original.thresholds
  const global = Object.hasOwn(rest, 'lines') ? [rest] : []

  for (const scope of [...global, worker]) {
    for (const metric of ['statements', 'branches', 'functions', 'lines']) {
      assert.ok(Number.isFinite(scope[metric]) && scope[metric] > 0 && scope[metric] <= 100)
    }
  }

  const expected = structuredClone(original)
  assert.equal(new Set(sharedModules).size, sharedModules.length)

  for (const file of sharedModules) {
    assert.ok(existsSync(file), file)
    assert.ok(
      original.include.some((glob) => matchesGlob(file, glob)),
      file
    )
    assert.ok(!original.exclude?.some((glob) => matchesGlob(file, glob)), file)
    expected.thresholds[file] = { statements: 100, branches: 100, functions: 100, lines: 100 }
  }

  const full = ['run', '--coverage', '--coverage.reportsDirectory=/tmp/example']

  for (const args of [['tests/dom'], ['--project', 'chrome'], ['-t', 'toast']]) {
    const focused = coverageForRun([...full, ...args])
    assert.equal(Object.hasOwn(focused, 'thresholds'), false)
    assert.deepEqual(focused.include, policy.coverage.include)
    assert.deepEqual(focused.exclude, policy.coverage.exclude)
  }

  for (const args of [
    [],
    ['--reporter=default', '--reporter=./scripts/ci/coverage-reporter.mjs'],
    ['--reporter', 'verbose', '--maxWorkers', '1'],
    ['--project=*'],
    ['-t', '.*'],
    ['--testNamePattern=^'],
    ['tests/'],
    ['./tests'],
    ['.'],
    ['--project=chrome', '--project=worker', '--project=node'],
  ]) {
    assert.deepEqual(coverageForRun([...full, ...args]), expected)
  }

  assert.deepEqual(coverageForRun([]), expected)
  assert.deepEqual(policy.coverage, original)
})

test('the runner preserves failures, keeps fresh reports and requires evidence on default full runs', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'vitest-reports-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const scripts = join(root, 'scripts/ci')
  const cache = join(root, 'node_modules/.cache/coverage')
  const vitest = join(root, 'node_modules/vitest')
  mkdirSync(scripts, { recursive: true })
  mkdirSync(join(root, 'config'))
  cpSync(new URL('../../config/shared-coverage.ts', import.meta.url), join(root, 'config/shared-coverage.ts'))
  mkdirSync(vitest, { recursive: true })
  mkdirSync(join(cache, 'lcov-report'), { recursive: true })

  for (const file of ['coverage-runner.mjs', 'coverage-reporter.mjs', 'coverage-policy.json']) {
    cpSync(new URL(file, import.meta.url), join(scripts, file))
  }

  for (const file of ['coverage-summary.json', 'lcov.info', 'cobertura-coverage.xml', 'lcov-report/index.html']) {
    writeFileSync(join(cache, file), 'stale')
  }

  writeFileSync(join(cache, 'unrelated.txt'), 'untouched')
  writeFileSync(
    join(vitest, 'vitest.mjs'),
    `
    import { writeFileSync } from 'node:fs'
    import { join } from 'node:path'
    const dir = process.argv.find(arg => arg.startsWith('--coverage.reportsDirectory=')).split('=')[1]
    writeFileSync(join(dir, 'coverage-summary.json'), 'fresh')
    writeFileSync(join(dir, 'coverage-final.json'), 'private')
    process.exitCode = 7
  `
  )

  const result = spawnSync(process.execPath, [join(scripts, 'coverage-runner.mjs'), '--gate'], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.equal(result.status, 7, result.stderr)
  assert.equal(readFileSync(join(cache, 'coverage-summary.json'), 'utf8'), 'fresh')
  assert.equal(readFileSync(join(cache, 'unrelated.txt'), 'utf8'), 'untouched')

  for (const file of ['lcov.info', 'cobertura-coverage.xml', 'lcov-report', 'coverage-final.json', executionReport]) {
    assert.equal(existsSync(join(cache, file)), false, file)
  }

  // A normal unfiltered coverage run must also reject a missing module.
  writeFileSync(
    join(vitest, 'vitest.mjs'),
    `
    import { mkdirSync, writeFileSync } from 'node:fs'
    import { join } from 'node:path'
    const dir = process.argv.find(arg => arg.startsWith('--coverage.reportsDirectory=')).split('=')[1]
    mkdirSync(join(dir, 'lcov-report'))

    for (const file of ['coverage-summary.json', 'coverage-final.json', 'lcov.info', 'cobertura-coverage.xml']) {
      writeFileSync(join(dir, file), '{}')
    }

  `
  )
  const incomplete = spawnSync(process.execPath, [join(scripts, 'coverage-runner.mjs')], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.equal(incomplete.status, 1)
  assert.match(incomplete.stderr, /Missing shared coverage/u)

  const focused = spawnSync(process.execPath, [join(scripts, 'coverage-runner.mjs'), '--project=node'], { cwd: root })
  assert.equal(focused.status, 0)

  writeFileSync(join(vitest, 'vitest.mjs'), 'process.exitCode = 8')
  const empty = spawnSync(process.execPath, [join(scripts, 'coverage-runner.mjs')], { cwd: root })
  assert.equal(empty.status, 8)
  assert.equal(existsSync(join(cache, 'coverage-summary.json')), false)
})

test('the gate rejects filters and the runner owns coverage options', () => {
  for (const args of [
    ['--gate', 'one.test.ts'],
    ['--gate', '--project=chrome'],
    ['--no-coverage'],
    ['--coverage.enabled=false'],
  ]) {
    const result = spawnSync(process.execPath, ['scripts/ci/coverage-runner.mjs', ...args], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /full suite|runner owns/)
  }
})

test('each site requires separate evidence for locale, notifications, visits and Worker limits', () => {
  const { thresholds } = coverageForRun(['run', '--coverage'])

  for (const file of [
    'src/i18n/locales.ts',
    'src/i18n/toast.ts',
    'src/lib/visits.ts',
    'worker/modules/visit-http.ts',
  ]) {
    assert.ok(sharedModules.includes(file), file)
    assert.deepEqual(thresholds[file], { statements: 100, branches: 100, functions: 100, lines: 100 }, file)
  }
})

test('a Node pool cannot stand in for the required Worker even with a passing file', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'vitest-worker-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = policy.suites.some(({ label }) => label === 'api') ? 'tests/api/request.test.ts' : 'tests/api.test.ts'
  mkdirSync(join(root, 'tests/api'), { recursive: true })
  const moduleId = join(root, file)
  writeFileSync(moduleId, '')
  const reporter = new CoverageReporter()
  reporter.onInit({ config: { root, coverage: { reportsDirectory: root } } })
  const module = { moduleId, project: { name: 'worker', config: { pool: 'forks' } } }
  assert.throws(() => reporter.onTestRunEnd([module], [], 'passed'), /Wrong Vitest project or pool/u)
  assert.equal(existsSync(join(root, executionReport)), false)
})
