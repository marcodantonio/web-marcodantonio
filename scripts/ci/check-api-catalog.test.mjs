import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkApiCatalog } from './check-api-catalog.mjs'

test('checks the local contract and any published discovery route against the site sources', async () => {
  await checkApiCatalog()
})

test('checks public discovery before the local contract and forwards the write mode exactly once', async () => {
  for (const write of [false, true]) {
    const calls = []
    await checkApiCatalog({
      write,
      discovery: async () => {
        await Promise.resolve()
        calls.push('discovery')
      },
      verify: (mode) => calls.push(mode),
    })
    assert.deepEqual(calls, ['discovery', write])
  }
})

test('a private catalog validates OpenAPI without invoking a public route', async () => {
  const calls = []
  await checkApiCatalog({ discovery: null, verify: (write) => calls.push(write) })
  assert.deepEqual(calls, [false])
})

test('discovery and OpenAPI failures both fail the catalog check', async () => {
  const failure = new Error('contract mismatch')
  const reject = async () => {
    throw failure
  }

  await assert.rejects(checkApiCatalog({ discovery: reject, verify: () => assert.fail('unexpected write') }), failure)
  await assert.rejects(checkApiCatalog({ discovery: null, verify: reject }), failure)
})
