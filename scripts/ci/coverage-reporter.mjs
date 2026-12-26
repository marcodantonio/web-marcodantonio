import { globSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, matchesGlob, relative, sep } from 'node:path'

/**
 * @type {{
 *   include: string,
 *   suites: { label: string, pattern: string, project: string, worker: boolean }[],
 *   gates: string[][]
 * }}
 */
export const policy = createRequire(import.meta.url)('./coverage-policy.json')

/** @import { Reporter, TestRunEndReason } from 'vitest/node' */
/**
 * @typedef {{
 *   moduleId: string,
 *   project: { name: string, config: { pool: string } },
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

    // A subset such as Ops also contributes to its parent project's total.
    const counts = new Map(policy.suites.toReversed().map(({ label }) => [label, 0]))

    for (const file of modules) {
      const name = relative(this.#root, file.moduleId).replaceAll(sep, '/')

      if (!this.#missing.delete(name)) {
        throw new Error(`Unexpected or duplicate Vitest file: ${name}`)
      }

      const suite = policy.suites.find(({ pattern }) => matchesGlob(name, pattern))
      const { project } = file
      const pool = project.config.pool
      const correctPool = suite?.worker
        ? pool === 'cloudflare-pool'
        : ['forks', 'threads', 'vmForks', 'vmThreads'].includes(pool)

      if (!suite || project.name !== suite.project || !correctPool) {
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
