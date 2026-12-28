// npm run stats reads the last 30 days online. Use npm run stats -- --local for the local copy.
import process from 'node:process'
import { database } from './cf.mjs'
import { runCf } from './ci/cf-command.mjs'
import { rawVisitQuery, runVisitReport } from './visits-report-core.mjs'
import { dimensions } from './visits-report-dimensions.mjs'

/** @typedef {{label: string, stdio: ['ignore', 'pipe', 'pipe']}} QueryOptions */

/**
 * Print all four visit tables once every query has succeeded.
 * @param {string[]} args
 * @param {(args: string[], options: QueryOptions) => string} [execute]
 * @param {Pick<Console, 'log' | 'table'>} [output]
 */
export function reportVisits(args, execute = runCf, output = console) {
  return runVisitReport(args, dimensions, rawVisitQuery(database, execute), output)
}

if (import.meta.main) {
  try {
    reportVisits(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'D1 report failed')
    process.exitCode = 1
  }
}
