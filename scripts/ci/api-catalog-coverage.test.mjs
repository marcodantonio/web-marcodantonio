import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertApiCoverage, catalogPath, indexApiCatalog } from './validate-api-catalog.mjs'

test('compares exact method and path pairs regardless of order or private metadata', () => {
  const list = { method: 'get', path: '/api/items' }
  const create = { method: 'post', path: list.path }
  const expected = indexApiCatalog([list, create])
  const exact = indexApiCatalog([{ ...create, auth: 'cookie' }, list])
  assertApiCoverage(expected, exact)

  const missing = indexApiCatalog([list])
  assert.throws(() => assertApiCoverage(expected, missing), /Expected 2 operations, found 1/u)
  assert.throws(() => assertApiCoverage(missing, exact), /Expected 1 operations, found 2/u)

  const wrong = indexApiCatalog([list, { ...create, method: 'put' }])
  assert.throws(() => assertApiCoverage(expected, wrong), /Missing operation for catalog entry post \/api\/items/u)
})

test('rejects encoded traversal, separators and control characters without rewriting valid paths', () => {
  for (const path of ['/a/%2e.', '/a/.%2E/b', '/a/%2fb', '/a/%5C', '/a/%00', '/a/\u0001', '/a/%zz']) {
    assert.throws(() => catalogPath(path), /Invalid API path/u)
  }

  assert.equal(catalogPath('/a/{id}/'), '/a/{id}/')
  assert.equal(catalogPath('/a/caf%C3%A9'), '/a/caf%C3%A9')
})
