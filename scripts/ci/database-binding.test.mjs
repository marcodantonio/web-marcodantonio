import assert from 'node:assert/strict'
import { test } from 'node:test'
import config from '../../cloudflare.config.ts'
import { targets } from './d1-bindings.mjs'

/** @typedef {{worker: {env: Record<string, {type?: string, id?: string, name?: string}>}}} Release */
/**
 * @param {Release | ((options: {mode: string, isPreview: boolean}) => Release)} source
 * @param {string} mode
 */
function release(source, mode) {
  return typeof source === 'function' ? source({ mode, isPreview: false }) : source
}

test('each release uses the same DB binding for Worker requests, migration and backup', () => {
  const identities = new Set()

  for (const [mode, resolve] of Object.entries(targets)) {
    const { worker } = release(config, mode)
    const bindings = Object.entries(worker.env).filter(([, value]) => value.type === 'd1')
    assert.deepEqual(
      bindings.map(([key]) => key),
      ['DB']
    )
    const database = resolve()
    assert.ok(database.id && database.name)
    assert.equal(bindings[0][1].id, database.id)
    assert.equal(bindings[0][1].name, database.name)
    assert.ok(!identities.has(database.id), 'Environments must use separate databases')
    identities.add(database.id)
  }
})
