import assert from 'node:assert/strict'
import { test } from 'node:test'
import { migrationArgs } from '../cf.mjs'
import { resolveDatabase } from './check-cloudflare-config.mjs'

test('migration commands target the configured database and keep local writes local', () => {
  const base = ['d1', 'migrations', 'apply', resolveDatabase().id, '--dir', 'migrations']
  assert.deepEqual(migrationArgs('local'), [...base, '--local'])
  assert.deepEqual(migrationArgs('production'), base)
})

test('there is no implicit remote database target', () => {
  for (const target of [undefined, '', 'prod', '--remote', '--local']) {
    assert.throws(() => migrationArgs(target), /target/u)
  }
})
