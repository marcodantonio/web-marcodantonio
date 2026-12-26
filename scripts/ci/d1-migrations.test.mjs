import assert from 'node:assert/strict'
import test from 'node:test'
import { d1MigrationArgs } from './d1-migrations.mjs'

test('only local migrations receive local storage flags', () => {
  const base = ['d1', 'migrations', 'apply', 'database-id', '--dir', 'migrations']
  assert.deepEqual(d1MigrationArgs('database-id', 'production'), base)
  assert.deepEqual(d1MigrationArgs('database-id', 'staging', 'tmp'), base)
  assert.deepEqual(d1MigrationArgs('database-id', 'local'), [...base, '--local'])
  assert.deepEqual(d1MigrationArgs('database-id', 'local', 'test data'), [
    ...base,
    '--local',
    '--persist-to',
    'test data',
  ])
})

test('an unknown target cannot silently select a remote migration', () => {
  for (const target of ['', 'remote', 'preview']) {
    assert.throws(() => d1MigrationArgs('database-id', target), /target/u)
  }
})
