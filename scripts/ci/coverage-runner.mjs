#!/usr/bin/env node

import { spawnSync } from 'node:child_process'
import { accessSync, constants, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { executionReport, policy } from './coverage-reporter.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const vitest = path.join(root, 'node_modules/vitest/vitest.mjs')
const requestedArguments = process.argv.slice(2)
const runGate = requestedArguments.includes('--gate')
const vitestArguments = requestedArguments.filter((argument) => argument !== '--gate')

if (runGate && vitestArguments.length) {
  throw new Error('verify:test requires the full suite. Use test:coverage for targeted runs.')
}

if (vitestArguments.some((argument) => /^--(?:no-)?coverage(?:[.=]|$)/.test(argument))) {
  throw new Error('The coverage runner owns all coverage options and its isolated report directory.')
}

/** @param {string} command @param {string[]} argumentsList */
function run(command, argumentsList) {
  const result = spawnSync(command, argumentsList, {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
  })

  if (result.error) {
    throw new Error(`${command} failed to start: ${result.error.message}`)
  }

  return result.status ?? 1
}

/** Retain user-facing formats only. Gates always read the private report. @param {string} reportDirectory */
function keepReports(reportDirectory) {
  const cache = path.join(root, 'node_modules', '.cache', 'coverage')
  mkdirSync(cache, { recursive: true })

  for (const name of ['coverage-summary.json', 'lcov.info', 'cobertura-coverage.xml', 'lcov-report']) {
    const target = path.join(cache, name)

    if (name === 'lcov-report') {
      rmSync(target, { recursive: true, force: true })
    }

    cpSync(path.join(reportDirectory, name), target, { recursive: true })
  }

  process.stdout.write(`Coverage reports saved in ${cache}\n`)
}

function main() {
  const reportDirectory = mkdtempSync(path.join(tmpdir(), 'vitest-coverage-'))
  const reportPath = path.join(reportDirectory, 'coverage-final.json')

  try {
    const vitestExitCode = run(process.execPath, [
      vitest,
      'run',
      '--coverage',
      `--coverage.reportsDirectory=${reportDirectory}`,
      ...(runGate ? ['--reporter=default', '--reporter=./scripts/ci/coverage-reporter.mjs'] : vitestArguments),
    ])

    if (vitestExitCode !== 0) {
      return vitestExitCode
    }

    accessSync(reportPath, constants.F_OK)

    if (runGate) {
      // Require evidence from this invocation even if Vitest exits successfully without calling the reporter.
      const summary = readFileSync(path.join(reportDirectory, executionReport), 'utf8')

      if (!summary.trim()) {
        throw new Error('Missing Vitest execution report')
      }

      process.stdout.write(summary)
    }

    keepReports(reportDirectory)

    if (!runGate) {
      return 0
    }

    for (const [script, ...args] of policy.gates) {
      const status = run(process.execPath, [path.join(root, 'scripts/ci', script), reportPath, ...args])

      if (status !== 0) {
        return status
      }
    }

    return 0
  } finally {
    rmSync(reportDirectory, { recursive: true, force: true })
  }
}

try {
  process.exitCode = main()
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
