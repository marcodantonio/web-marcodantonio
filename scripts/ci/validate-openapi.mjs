import SwaggerParser from '@apidevtools/swagger-parser'
import { generateApiCatalog } from './generate-api-catalog.mjs'
import { apiMethods, assertApiCoverage } from './validate-api-catalog.mjs'

/**
 * @typedef {{ in?: string, name?: string, required?: boolean }} Parameter
 * @typedef {{ operationId?: string, parameters?: Parameter[] }} Operation
 * @typedef {{ method: string, path: string, operationId?: string }} CatalogEntry
 */

/**
 * @param {Set<string>} ids
 * @param {Operation} operation
 * @param {string} path
 * @param {Parameter[]} pathParameters
 */
function registerOperation(ids, operation, path, pathParameters) {
  const { operationId } = operation

  if (!operationId?.trim()) {
    throw new Error('Missing operationId on ' + path)
  }

  if (ids.has(operationId)) {
    throw new Error('Duplicate operationId ' + operationId)
  }

  ids.add(operationId)
  const parameters = [...(operation.parameters ?? []), ...pathParameters]

  for (const [, name] of path.matchAll(/\{([^}]+)\}/gu)) {
    const parameter = parameters.find((item) => item.in === 'path' && item.name === name)

    if (!parameter?.required) {
      throw new Error('Missing required path parameter ' + name + ' on ' + path)
    }
  }

  for (const parameter of parameters) {
    if (parameter.in === 'path' && !path.includes('{' + parameter.name + '}')) {
      throw new Error('Unexpected path parameter ' + parameter.name + ' on ' + path)
    }
  }
}

/**
 * Validate the same JSON a consumer receives. Resolve local pointers on a copy
 * so the validator cannot replace references in the original document.
 * @param {unknown} document
 * @param {CatalogEntry[]} catalog
 */
export async function validateOpenApi(document, catalog) {
  const expected = generateApiCatalog(catalog, { requireOperationIds: true })
  const json = JSON.stringify(document)
  const copy = JSON.parse(json, (key, value) => {
    if ((key === '$ref' || key === '$dynamicRef') && (typeof value !== 'string' || !value.startsWith('#/'))) {
      throw new Error('The API contract must use local references')
    }

    return value
  })
  const contract = await SwaggerParser.validate(copy, { resolve: { external: false, file: false, http: false } })
  /** @type {Set<string>} */
  const ids = new Set()
  /** @type {Map<string, Operation>} */
  const operations = new Map()

  // Two template names cannot disambiguate the same URL at dispatch time.
  const templates = new Set()

  for (const [path, item] of Object.entries(contract.paths ?? {})) {
    if (path.startsWith('x-')) {
      continue
    }

    const template = path.replaceAll(/\{[^}]+\}/gu, '{}')

    if (templates.has(template)) {
      throw new Error('Ambiguous path template on ' + path)
    }

    templates.add(template)

    if (!item || !apiMethods.some((method) => Object.hasOwn(item, method))) {
      throw new Error('Empty path item on ' + path)
    }

    for (const [method, operation] of Object.entries(item)) {
      if (apiMethods.includes(method)) {
        const parameters = item.parameters ?? []
        registerOperation(ids, operation, path, parameters)
        operations.set(method + ' ' + path, operation)
      }
    }
  }

  assertApiCoverage(expected, operations)

  for (const [key, { operationId }] of expected) {
    if (operations.get(key)?.operationId !== operationId) {
      throw new Error('Unexpected operationId on ' + key)
    }
  }

  return json
}
