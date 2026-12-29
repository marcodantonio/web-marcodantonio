import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkBindings, checkWorkerSecrets } from './check-worker-secrets.mjs'

test('validates required declarations without accepting a text substitute or disclosing values', () => {
  const secret = { type: 'secret' }
  const text = { type: 'text', value: 'private-sample' }

  for (const env of [{}, { KEY: text }, { KEY: secret, UNKNOWN: secret }, { KEY: secret, OPTIONAL: text }]) {
    assert.throws(() => checkBindings(env, ['KEY'], ['OPTIONAL']), {
      message: 'Unexpected Worker secret configuration',
    })
  }

  const hidden = Object.defineProperty({}, 'KEY', { value: text })
  assert.throws(() => checkBindings(hidden, ['KEY']), /configuration/u)
  assert.throws(() => checkBindings({ KEY: secret, NEW_API_TOKEN: text }, ['KEY']), /configuration/u)
  assert.equal(checkBindings({ KEY: secret, OTHER: text }, ['KEY']), 1)
  assert.equal(checkBindings({ KEY: secret, OPTIONAL: secret }, ['KEY'], ['OPTIONAL']), 2)
  assert.throws(() => checkBindings(Object.create({ KEY: secret }), ['KEY']), /configuration/u)
})

test('loads only the declared release profiles without contacting a provider', async () => {
  const profiles = await checkWorkerSecrets()
  assert.ok(profiles.production > 0)

  if (Object.hasOwn(profiles, 'staging')) {
    assert.equal(profiles.staging, profiles.production)
  }
})
