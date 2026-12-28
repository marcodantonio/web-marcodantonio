import { globSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, matchesGlob, relative, sep } from 'node:path'
import { sharedModules } from '../../config/shared-coverage.ts'

/**
 * @type {{
 *   include: string,
 *   suites: { label: string, pattern: string, project: string, worker: boolean }[],
 *   gates: string[][]
 * }}
 */
export const policy = createRequire(import.meta.url)('./coverage-policy.json')

/**
 * A threshold alone cannot prove that the provider included a file in this run.
 * Require actual executable lines and statements, but allow a module without branches.
 * @param {string} root
 * @param {Record<string, Record<string, { total: number, covered: number }>>} summary
 */
export function requireSharedCoverage(root, summary) {
  for (const file of sharedModules) {
    const entry = summary[join(root, file)]

    if (!entry) {
      throw new Error('Missing shared coverage for ' + file)
    }

    for (const metric of ['statements', 'branches', 'functions', 'lines']) {
      const counts = entry[metric]
      const minimum = metric === 'lines' || metric === 'statements' ? 1 : 0

      if (!Number.isSafeInteger(counts?.total) || counts.total < minimum || counts.covered !== counts.total) {
        throw new Error('Incomplete ' + metric + ' coverage for ' + file)
      }
    }
  }
}

/** @import { Reporter, TestRunEndReason } from 'vitest/node' */
/**
 * @typedef {{
 *   moduleId: string,
 *   project: { name: string, config: { pool: string, browser?: { enabled: boolean, name?: string } } },
 *   state(): string,
 *   children: {
 *     allTests(): Iterable<{ result(): { state: string } }>,
 *     allSuites(): Iterable<{ state(): string }>
 *   }
 * }} ReportedFile
 */

/** Private receipt written only after the complete suite passes. */
export const executionReport = 'test-execution.txt'

/**
 * Vitest can report a passing run even when an entire project was omitted.
 * @implements {Reporter}
 */
export default class CoverageReporter {
  #root = ''
  #reportPath = ''
  /** @type {Set<string>} */
  #missing = new Set()

  /** @param {{config: {root: string, coverage: {reportsDirectory: string}}}} vitest */
  onInit({ config }) {
    this.#root = config.root
    this.#reportPath = join(config.coverage.reportsDirectory, executionReport)
    // Take the inventory independently of Vitest's project selection. Playwright owns tests/e2e.
    const files = globSync(policy.include, { cwd: config.root, exclude: ['tests/e2e/**'] })
    this.#missing = new Set(files.map((file) => file.replaceAll(sep, '/')))
  }

  /**
   * @param {readonly ReportedFile[]} modules
   * @param {readonly unknown[]} errors
   * @param {TestRunEndReason} reason
   */
  onTestRunEnd(modules, errors, reason) {
    if (reason !== 'passed' || errors.length) {
      return
    }

    // Keep project totals before named scopes (Ops, API) regardless of matching priority.
    const projects = policy.suites.filter(({ label, project }) => label === project)
    const scopes = policy.suites.filter(({ label, project }) => label !== project)
    const counts = new Map([...projects.reverse(), ...scopes.reverse()].map(({ label }) => [label, 0]))

    for (const file of modules) {
      const name = relative(this.#root, file.moduleId).replaceAll(sep, '/')

      if (!this.#missing.delete(name)) {
        throw new Error(`Unexpected or duplicate Vitest file: ${name}`)
      }

      const suite = policy.suites.find(({ pattern }) => matchesGlob(name, pattern))
      const { project } = file
      const { pool, browser } = project.config
      const correctBrowser =
        suite?.project === 'chrome' ? browser?.enabled === true && browser.name === 'chromium' : !browser?.enabled
      const correctPool = suite?.worker
        ? pool === 'cloudflare-pool'
        : ['forks', 'threads', 'vmForks', 'vmThreads'].includes(pool)

      if (!suite || project.name !== suite.project || !correctPool || !correctBrowser) {
        throw new Error(`Wrong Vitest project or pool for ${name}`)
      }

      const tests = [...file.children.allTests()]

      if (
        file.state() !== 'passed' ||
        tests.length === 0 ||
        tests.some((test) => test.result().state !== 'passed') ||
        [...file.children.allSuites()].some((suite) => suite.state() !== 'passed')
      ) {
        throw new Error(`Empty or incomplete Vitest file: ${name}`)
      }

      for (const { label, pattern, project: owner } of policy.suites) {
        if (owner === project.name && matchesGlob(name, pattern)) {
          counts.set(label, (counts.get(label) ?? 0) + 1)
        }
      }
    }

    if (this.#missing.size) {
      throw new Error(`Missing ${this.#missing.size} Vitest files: ${[...this.#missing].slice(0, 10).join(', ')}`)
    }

    for (const [label, count] of counts) {
      if (!count) {
        throw new Error(`Empty ${label} test inventory`)
      }
    }

    const summary = [...counts].map(([label, count]) => `${label}=${count}`).join(', ')
    writeFileSync(this.#reportPath, `Verified Vitest files: ${summary}\n`, { flag: 'wx' })
  }
}
