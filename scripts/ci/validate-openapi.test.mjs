import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generateOpenApi } from './generate-openapi.mjs'
import { test } from 'node:test'
import { validateOpenApi } from './validate-openapi.mjs'

const catalog = [{ method: 'get', path: '/api/items/{id}', operationId: 'readItem' }]
const expanded = [...catalog, { method: 'delete', path: '/api/items/{id}', operationId: 'deleteItem' }]

function specimen(openapi = '3.1.0') {
  return {
    openapi,
    info: { title: 'Local contract', version: '1' },
    paths: {
      '/api/items/{id}': {
        get: {
          operationId: 'readItem',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 200: { $ref: '#/components/responses/Item' } },
        },
      },
    },
    components: { responses: { Item: { description: 'One item' } } },
  }
}

test('validates the serialized document without replacing references in the published schema', async () => {
  for (const version of ['3.0.3', '3.1.0']) {
    const doc = specimen(version)
    const original = JSON.stringify(doc)
    assert.equal(await validateOpenApi(doc, catalog), original)
    assert.equal(JSON.stringify(doc), original)
  }
})

test('rejects invalid schema data, unresolved pointers and non-local references', async () => {
  const invalid = specimen()
  delete invalid.info.version
  await assert.rejects(validateOpenApi(invalid, catalog), /validation failed/iu)
  const doc = specimen()
  const response = doc.paths['/api/items/{id}'].get.responses[200]
  response.$ref = '#/components/responses/Missing'
  await assert.rejects(validateOpenApi(doc, catalog), /missing/iu)

  for (const ref of ['https://invalid.example/schema', 'file:///invalid.json', '../schema.json', '//invalid.example']) {
    response.$ref = ref
    await assert.rejects(validateOpenApi(doc, catalog), /local references/u)
  }
})

test('rejects empty or repeated route metadata even with a valid OpenAPI document', async () => {
  const empty = { ...specimen(), paths: {} }
  await assert.rejects(validateOpenApi(empty, []), /Empty API catalog/u)
  await assert.rejects(validateOpenApi(specimen(), [...catalog, ...catalog]), /Duplicate API route/u)
})

test('requires a one-to-one mapping between catalog operations and documentation', async () => {
  const doc = specimen()
  await assert.rejects(validateOpenApi(doc, expanded), /Expected 2 operations, found 1/u)
  await assert.rejects(validateOpenApi(doc, [{ ...catalog[0], path: '/api/typo/{id}' }]), /Missing operation/u)
  await assert.rejects(validateOpenApi(doc, [{ ...catalog[0], method: 'post' }]), /Missing operation/u)
  await assert.rejects(validateOpenApi(doc, [{ ...catalog[0], operationId: 'incorrect' }]), /Unexpected operationId/u)
  const item = doc.paths['/api/items/{id}']
  item.delete = structuredClone(item.get)
  await assert.rejects(validateOpenApi(doc, expanded), /Duplicate operationId/u)
  delete item.delete.operationId
  await assert.rejects(validateOpenApi(doc, expanded), /Missing operationId/u)
})

test('a path placeholder must have a matching required path parameter', async () => {
  const doc = specimen()
  const item = doc.paths['/api/items/{id}']
  item.get.parameters[0].name = 'other'
  await assert.rejects(validateOpenApi(doc, catalog), /path parameter id/u)
  item.get.parameters[0].name = 'id'
  item.get.parameters[0].required = false
  await assert.rejects(validateOpenApi(doc, catalog), /required must be equal to constant/u)
  item.get.parameters[0].required = true
  item.parameters = item.get.parameters
  delete item.get.parameters
  await validateOpenApi(doc, catalog)
})

test('requires a stable operationId for every catalog entry', async () => {
  const { method, path } = catalog[0]
  await assert.rejects(validateOpenApi(specimen(), [{ method, path }]), /Missing catalog operationId/u)
})

test('generates the validated contract and optional Shield file only after both pass', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openapi-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const openapi = specimen()
  const shield = specimen('3.0.3')
  await assert.rejects(generateOpenApi({ openapi, shield: {} }, catalog, directory))
  assert.deepEqual(await readdir(directory), [])
  await generateOpenApi({ openapi, shield }, catalog, directory)
  assert.deepEqual(JSON.parse(await readFile(join(directory, 'openapi.json'), 'utf8')), openapi)
  assert.equal(await readFile(join(directory, 'api-shield.json'), 'utf8'), JSON.stringify(shield))
})

test('rejects incompatible Shield versions and oversized UTF-8 output before writing', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openapi-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const openapi = specimen()
  const shield = specimen('3.0.3')
  shield.info.title = 'à'.repeat(103000)
  await assert.rejects(generateOpenApi({ openapi, shield: openapi }, catalog, directory), /Shield requires OpenAPI/u)
  await assert.rejects(generateOpenApi({ openapi, shield }, catalog, directory), /Shield exceeds/u)
  assert.deepEqual(await readdir(directory), [])
})

test('rejects undocumented empty path items and ambiguous parameter aliases', async () => {
  const doc = specimen()
  doc.paths['/api/extra'] = { summary: 'No HTTP operation' }
  await assert.rejects(validateOpenApi(doc, catalog), /Empty path item/u)
  delete doc.paths['/api/extra']
  const alias = structuredClone(doc.paths['/api/items/{id}'])
  alias.get.operationId = 'getAlias'
  alias.get.parameters[0].name = 'alias'
  doc.paths['/api/items/{alias}'] = alias
  await assert.rejects(
    validateOpenApi(doc, [
      ...catalog,
      {
        method: 'get',
        path: '/api/items/{alias}',
        operationId: 'getAlias',
      },
    ]),
    /Ambiguous path template/u
  )
})

test('cannot hide an external JSON Schema reference inside a 3.1 response', async () => {
  const doc = specimen()
  doc.components.responses.Item.content = {
    'application/json': { schema: { $dynamicRef: '../external.json#item' } },
  }

  await assert.rejects(validateOpenApi(doc, catalog), /local references/u)
})

test('catalog coverage rejects an undocumented extra method even when its ID is unique', async () => {
  const doc = specimen()
  const item = doc.paths['/api/items/{id}']
  item.delete = { ...item.get, operationId: 'deleteItem' }
  await assert.rejects(validateOpenApi(doc, catalog), /Expected 1 operations, found 2/u)
})

test('validates both documents in memory without an output directory', async () => {
  const openapi = specimen()
  const shield = specimen('3.0.3')
  await generateOpenApi({ openapi, shield }, catalog, null)
  await assert.rejects(generateOpenApi({ openapi, shield: openapi }, catalog, null), /Shield requires OpenAPI/u)
  await assert.rejects(generateOpenApi({ openapi, shield }, expanded, null))
})
