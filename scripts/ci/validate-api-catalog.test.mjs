import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalogPath, indexApiCatalog } from './validate-api-catalog.mjs'

test('indexes method and path together without losing metadata or trailing slashes', () => {
  const read = { method: 'get', path: '/api/items/{id}', operationId: 'readItem' }
  const remove = { method: 'delete', path: read.path }
  const entries = indexApiCatalog([read, remove])
  assert.equal(entries.get('get /api/items/{id}'), read)
  assert.equal(entries.get('delete /api/items/{id}'), remove)
  assert.equal(catalogPath('/en/agents/'), '/en/agents/')
})

test('rejects empty catalogs, duplicate operations and unknown methods', () => {
  const entry = { method: 'post', path: '/api/contact' }
  assert.throws(() => indexApiCatalog([]), /Empty API catalog/u)
  assert.throws(() => indexApiCatalog([entry, { ...entry }]), /Duplicate.*post \/api\/contact/u)
  assert.throws(() => indexApiCatalog([{ ...entry, method: 'fetch' }]), /Invalid API method/u)
})

test('only accepts local route paths without search, fragment or ambiguous segments', () => {
  const invalid = ['relative', 'https://other.test/x', '//other.test', '/a?x', '/a#x', '/a\\b', '/a/../b', '/a b']

  for (const path of invalid) {
    assert.throws(() => catalogPath(path), /Invalid API path/u)
    assert.throws(() => indexApiCatalog([{ method: 'get', path }]), /Invalid API path/u)
  }
})
