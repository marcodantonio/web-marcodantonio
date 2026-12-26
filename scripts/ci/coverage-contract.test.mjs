import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, matchesGlob, resolve } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import CoverageReporter, { executionReport, policy } from './coverage-reporter.mjs'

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
      project: { name: suite.project, config: { pool: suite.worker ? 'cloudflare-pool' : 'forks' } },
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

test('the gate rejects filters and the runner owns coverage options', () => {
  for (const args of [['--gate', 'one.test.ts'], ['--no-coverage'], ['--coverage.enabled=false']]) {
    const result = spawnSync(process.execPath, ['scripts/ci/coverage-runner.mjs', ...args], { encoding: 'utf8' })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /full suite|runner owns/)
  }
})
