import assert from 'node:assert/strict'
import { test } from 'node:test'
import { d1Failed, readD1Rows } from './d1-result.mjs'

const valid = {
  columns: ['title', 'count'],
  rows: [
    ['zero', 0],
    ['empty', null],
  ],
}

test('a cf result can omit success or supply true, including empty errors', () => {
  for (const fields of [{}, { success: true, errors: [] }]) {
    const entry = { ...fields, results: valid }
    assert.equal(d1Failed(entry), false)
    assert.deepEqual(readD1Rows(entry), [
      { title: 'zero', count: 0 },
      { title: 'empty', count: null },
    ])
  }
})

test('explicit errors invalidate a result without leaking provider details', () => {
  for (const fields of [
    { success: false },
    { error: 'private' },
    { errors: [{ message: 'private' }] },
    { errors: {} },
    { success: 0 },
  ]) {
    assert.equal(d1Failed(fields), true)
    assert.throws(() => readD1Rows({ ...fields, results: valid }), { message: 'D1 query failed' })
  }
})

test('ambiguous column names or missing cells cannot silently overwrite data', () => {
  for (const results of [
    { columns: ['one', 'one'], rows: [[1, 2]] },
    { columns: [''], rows: [[1]] },
    { columns: ['one'], rows: [[1, 2]] },
    { columns: ['one'], rows: [null] },
    { columns: ['one'], rows: null },
    { columns: null, rows: [] },
    null,
  ]) {
    assert.throws(() => readD1Rows({ results }), { message: 'D1 query payload is malformed' })
  }
})
