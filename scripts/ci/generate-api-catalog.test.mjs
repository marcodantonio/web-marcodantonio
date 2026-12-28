import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateApiCatalog } from './generate-api-catalog.mjs'

test('generates the same method and path index in either source order, preserving local metadata', () => {
  const change = Object.freeze({ method: 'patch', path: '/items/{id}', auth: 'cookie' })
  const read = Object.freeze({ method: 'get', path: '/items/{id}', auth: 'anonymous' })
  const list = Object.freeze({ method: 'get', path: '/items/' })
  const entries = Object.freeze([change, list, read])
  const routes = generateApiCatalog(entries)

  assert.deepEqual([...routes.keys()], ['get /items/', 'get /items/{id}', 'patch /items/{id}'])
  assert.deepEqual([...generateApiCatalog([...entries].reverse())], [...routes])
  assert.equal(routes.get('patch /items/{id}'), change)
  assert.equal(routes.get('get /items/{id}'), read)
})

test('fails before a generated catalog can hide duplicate operations or invalid paths', () => {
  const route = { method: 'post', path: '/api/items' }
  assert.throws(() => generateApiCatalog([]), /Empty API catalog/u)
  assert.throws(() => generateApiCatalog([route, { ...route, auth: 'other' }]), /Duplicate API route/u)
  assert.throws(() => generateApiCatalog([{ ...route, path: '/api/%2e./private' }]), /Invalid API path/u)
  assert.throws(() => generateApiCatalog([{ ...route, method: 'POST' }]), /Invalid API method/u)
})

test('OpenAPI generation requires distinct nonblank operation IDs even across different paths', () => {
  const options = { requireOperationIds: true }
  const route = { method: 'get', path: '/items', operationId: 'list' }
  const other = { ...route, path: '/other' }
  const routes = generateApiCatalog([route, { ...other, operationId: 'readOther' }], options)
  assert.equal(routes.get('get /other').operationId, 'readOther')
  assert.throws(() => generateApiCatalog([route, other], options), /Duplicate operationId list/u)

  for (const operationId of [undefined, '', '  ', 42]) {
    assert.throws(() => generateApiCatalog([{ ...route, operationId }], options), /Missing catalog operationId/u)
  }
})
