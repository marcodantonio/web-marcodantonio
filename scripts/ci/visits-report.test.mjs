import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'
import { reportVisits } from '../visits-report.mjs'
import { targets } from './d1-bindings.mjs'
import { sectionColumns, sectionTitles } from './test-site.mjs'

/** @import { QueryOptions } from '../visits-report.mjs' */

const database = targets.production().id
const columns = [
  ['day', 'visitors', 'visits'],
  ['came_from', 'country', 'device', 'language', 'visits'],
  ...sectionColumns,
]
const queries = readFileSync(new URL('../visits-report.sql', import.meta.url), 'utf8')
  .trim()
  .split(/;\s*/u)
  .filter(Boolean)

/**
 * @param {unknown} columns
 * @param {unknown} rows
 */
function result(columns, rows) {
  return JSON.stringify([{ success: true, results: { columns, rows } }])
}

/** @param {(string | Error)[]} [responses] */
function mockReport(responses = []) {
  /** @type {{args: string[], options: QueryOptions}[]} */
  const calls = []
  /** @type {unknown[]} */
  const output = []

  /**
   * @param {string[]} args
   * @param {QueryOptions} options
   */
  function execute(args, options) {
    calls.push({ args, options })
    const response = responses.shift()

    if (response instanceof Error) {
      throw response
    }

    return response ?? result(columns[calls.length - 1], [])
  }

  /** @type {Pick<Console, 'log' | 'table'>} */
  const printer = { log: (text) => output.push(text), table: (rows) => output.push(rows) }
  /** @param {string[]} args */
  const run = (args) => reportVisits(args, execute, printer)

  return { calls, output, run }
}

for (const { args, target } of [
  { args: [], target: 'remote' },
  { args: ['--remote'], target: 'remote' },
  { args: ['--local'], target: 'local' },
]) {
  test(`runs each project query once on ${target} with ${args[0] ?? 'no arguments'}`, () => {
    const report = mockReport()
    report.run(args)
    assert.equal(report.calls.length, 4)
    assert.equal(queries.length, 4)
    assert.ok(database)

    for (const [index, call] of report.calls.entries()) {
      const flags = target === 'local' ? ['--local'] : []
      assert.deepEqual(call.args, ['d1', 'raw', database, '--sql', queries[index], ...flags])
      assert.deepEqual(call.options.stdio, ['ignore', 'pipe', 'pipe'])
    }

    assert.equal(report.output[0], `D1 visits (${target})`)
  })
}

test('rejects unknown, repeated and conflicting options before calling cf', () => {
  for (const args of [
    ['--loacl'],
    ['local'],
    ['--local=false'],
    ['--remote', 'extra'],
    ['--local', '--local'],
    ['--remote', '--remote'],
    ['--local', '--remote'],
    ['--remote', '--local'],
  ]) {
    const report = mockReport()
    assert.throws(() => report.run(args), /Usage: npm run stats .*--local.*--remote/u)
    assert.equal(report.calls.length, 0)
    assert.deepEqual(report.output, [])
  }
})

test('prints titled tables in query order, retaining nulls and zeroes and marking empty sections', () => {
  const report = mockReport([
    result(columns[0], [
      ['2026-01-02', 2, 3],
      ['2026-01-01', 0, 0],
    ]),
    result(columns[1], [['direct', null, 'phone', 'it', 3]]),
    result(columns[2], []),
    result(columns[3], [['play', 'home', 1, 1]]),
  ])
  report.run(['--local'])
  assert.deepEqual(report.output, [
    'D1 visits (local)',
    '\nVisits per day',
    [
      { day: '2026-01-02', visitors: 2, visits: 3 },
      { day: '2026-01-01', visitors: 0, visits: 0 },
    ],
    '\nWhere they come from',
    [{ came_from: 'direct', country: null, device: 'phone', language: 'it', visits: 3 }],
    '\n' + sectionTitles[0],
    'Nothing yet',
    '\n' + sectionTitles[1],
    [Object.fromEntries(sectionColumns[1].map((name, index) => [name, ['play', 'home', 1, 1][index]]))],
  ])
})

test('labels the failing query and propagates the CLI error without printing a partial report', () => {
  const failure = new Error('cf timed out')
  const report = mockReport([result(columns[0], [['private', 1, 1]]), failure])
  assert.throws(() => report.run(['--local']), failure)
  assert.equal(report.calls[1].options.label, 'D1 query (local): Where they come from')
  assert.equal(report.calls.length, 2)
  assert.deepEqual(report.output, [])
})

test('rejects malformed or unsuccessful D1 responses without disclosing their contents', () => {
  for (const response of [
    'private non-JSON output',
    'null',
    '{}',
    '[]',
    '[{},{}]',
    '[{}]',
    '[{"success":false,"error":"private","results":{"columns":["x"],"rows":[]}}]',
    result(['day', 'visitors', 'visitor'], []),
    result(['day', 'visitors', 'visits', 'ip'], []),
    result(null, []),
    result([null], []),
    result(['a', 'a'], [[1, 2]]),
    result(['day'], null),
    result(['day'], [{}]),
    result(['day'], [[]]),
    result(['day'], [[1, 2]]),
  ]) {
    const report = mockReport([response])
    assert.throws(() => report.run(['--remote']), { message: 'Invalid D1 response (remote): Visits per day' })
    assert.equal(report.calls.length, 1)
    assert.deepEqual(report.output, [])
  }
})

const failureFields = [
  { success: null },
  { success: 0 },
  { success: 'false' },
  { error: 'private' },
  { errors: [{ message: 'private' }] },
  { success: true, errors: 'private' },
  { success: true, error: 'private' },
]

test('malformed success flags and explicit errors invalidate empty visit reports', () => {
  for (const fields of failureFields) {
    const report = mockReport([JSON.stringify([{ ...fields, results: { columns: columns[0], rows: [] } }])])
    assert.throws(() => report.run(['--local']), /Invalid D1 response/u)
    assert.deepEqual(report.output, [])
  }
})
