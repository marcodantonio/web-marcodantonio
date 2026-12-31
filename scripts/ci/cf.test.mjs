import assert from 'node:assert/strict'
import { test } from 'node:test'
import { localArguments, resolveDatabase, resolveWorker } from './cf.mjs'
import { d1MigrationArgs } from './d1-migrations.mjs'

test('migration commands target the configured database and keep local writes local', () => {
  const { id } = resolveDatabase('production')
  const base = ['d1', 'migrations', 'apply', id, '--dir', 'migrations']
  assert.deepEqual(d1MigrationArgs(id, 'production'), base)
  assert.deepEqual(d1MigrationArgs(id, 'local'), [...base, '--local'])
  assert.deepEqual(localArguments('local', 'state'), ['--local', '--persist-to', 'state'])
  assert.deepEqual(localArguments('production', 'state'), [])
})

test('there is no implicit target and an incomplete Worker is refused', () => {
  for (const target of [undefined, '', 'prod', '--remote', '--local']) {
    assert.throws(() => resolveWorker(target), /target/u)
    assert.throws(() => d1MigrationArgs('id', target), /target/u)
  }

  assert.throws(() => resolveWorker('production', () => ({})), /missing/u)
  assert.throws(() => resolveDatabase('production', { worker: { env: {} } }), /Unable to resolve DB/u)
})
