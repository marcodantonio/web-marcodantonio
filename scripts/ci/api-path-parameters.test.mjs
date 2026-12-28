import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateOpenApi } from './validate-openapi.mjs'

test('both projections reject extra path parameters even when all placeholders are present', async () => {
  const operationId = 'get_item'
  const path = '/api/items/{id}'
  const catalog = [{ method: 'get', path, operationId }]
  const parameter = { name: 'id', in: 'path', required: true, schema: { type: 'string' } }

  for (const openapi of ['3.0.3', '3.1.0']) {
    const get = { operationId, responses: { 200: { description: 'Item' } } }
    const parameters = [parameter, { ...parameter, name: 'other' }]
    const doc = { openapi, info: { title: 'Items', version: '1' }, paths: { [path]: { parameters, get } } }
    await assert.rejects(validateOpenApi(doc, catalog), /path parameter|path params|path parameters/iu)
  }
})
