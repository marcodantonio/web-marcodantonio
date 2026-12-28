import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertDocumentedEndpoints } from './openapi-docs.mjs'
import { indexApiCatalog } from './validate-api-catalog.mjs'

const catalog = indexApiCatalog([
  { method: 'get', path: '/api/items/{id}' },
  { method: 'post', path: '/api/items' },
  { method: 'get', path: '/cv/it' },
])

test('current guides can use router parameters, OpenAPI templates and query examples', () => {
  const text = [
    'Read `GET /api/items/:id` or `GET /api/items/{id}?detail=yes`.',
    'Use `POST /api/items` and `GET /cv/it`.',
    'The protocol endpoint `POST /mcp` and the page `GET /about` have separate contracts.',
  ].join('\n')
  assertDocumentedEndpoints(catalog, text, 'guide.md')
  assertDocumentedEndpoints(catalog, 'GET /api/items/:id HTTP/1.1', 'request.md')
  assert.throws(() => assertDocumentedEndpoints(catalog, 'POST /api/items/{id}', 'request.md'), /request\.md:1/u)
  assert.throws(() => assertDocumentedEndpoints(catalog, '| `POST` | `/api/items/{id}` |', 'guide.md'), /guide\.md:1/u)
})

test('points to the stale verb or address even when both exist in other operations', () => {
  for (const endpoint of [
    'GET /api/items',
    'POST /api/items/:id',
    'GET /api/items/:other',
    'GET /cv/fr',
    'DELETE /api/items',
  ]) {
    assert.throws(
      () => assertDocumentedEndpoints(catalog, '# Guide\nUse `' + endpoint + '`.', 'guide.md'),
      /guide\.md:2/u
    )
  }
})
