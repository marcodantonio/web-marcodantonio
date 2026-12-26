// npm run stats reads the last 30 days online. Use npm run stats -- --local for the local copy.
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { URL } from 'node:url'
import { database } from './cf.mjs'
import { readD1Rows } from './ci/d1-result.mjs'
import { runCf } from './ci/cf-command.mjs'

const titles = ['Visits per day', 'Where they come from', 'Chapters seen', 'Buttons used']

/**
 * @param {string} raw
 * @param {string} target
 * @param {string} title
 */
function parseRows(raw, target, title) {
  const label = `Invalid D1 response (${target}): ${title}`
  try {
    const response = JSON.parse(raw)

    if (Array.isArray(response) && response.length === 1) {
      return readD1Rows(response[0])
    }
  } catch {
    // A JSON syntax error can quote the original response.
    throw new Error(label)
  }

  throw new Error(label)
}

/** @typedef {{label: string, stdio: ['ignore', 'pipe', 'pipe']}} QueryOptions */

/**
 * Print all four visit tables once every query has succeeded.
 * @param {string[]} args
 * @param {(args: string[], options: QueryOptions) => string} [execute]
 * @param {Pick<Console, 'log' | 'table'>} [output]
 */
export function reportVisits(args, execute = runCf, output = console) {
  const [flag = '--remote'] = args

  if (args.length > 1 || (flag !== '--local' && flag !== '--remote')) {
    throw new Error('Usage: npm run stats -- [--local | --remote] (default: --remote)')
  }

  const id = database

  if (!id) {
    throw new Error('Missing D1 database ID')
  }

  // cf d1 raw is remote by default and only accepts a flag for local access.
  const target = flag.slice(2)
  const flags = flag === '--local' ? ['--local'] : []
  const queries = readFileSync(new URL('visits-report.sql', import.meta.url), 'utf8')
    .replace(/^\s*--.*$/gmu, '')
    .split(';')
    .map((query) => query.trim())
    .filter(Boolean)

  if (queries.length !== titles.length || queries.some((query) => !/^SELECT\b/iu.test(query))) {
    throw new Error('Expected one SELECT per section in visits-report.sql')
  }

  // cf returns the last result of a command. Read each section before printing any of them.
  const tables = queries.map((query, index) => {
    const title = titles[index]
    const raw = execute(['d1', 'raw', id, '--sql', query, ...flags], {
      label: `D1 query (${target}): ${title}`,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    return parseRows(raw, target, title)
  })

  output.log(`D1 visits (${target})`)

  for (const [index, rows] of tables.entries()) {
    output.log(`\n${titles[index]}`)

    if (rows.length) {
      output.table(rows)
    } else {
      output.log('Nothing yet')
    }
  }
}

if (import.meta.main) {
  try {
    reportVisits(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'D1 report failed')
    process.exitCode = 1
  }
}
