import { indexApiCatalog } from './validate-api-catalog.mjs'

/**
 * Generate an ordered local index from the operations selected by the site.
 * Keep metadata on its original entry. Only OpenAPI projections need operation IDs.
 * @template {{ method: string, path: string, operationId?: string }} Entry
 * @param {readonly Entry[]} entries
 * @param {{ requireOperationIds?: boolean }} [options]
 */
export function generateApiCatalog(entries, { requireOperationIds = false } = {}) {
  const routes = indexApiCatalog(entries)

  if (requireOperationIds) {
    const ids = new Set()

    for (const [key, { operationId }] of routes) {
      if (typeof operationId !== 'string' || !operationId.trim() || operationId !== operationId.trim()) {
        throw new Error('Missing catalog operationId on ' + key)
      }

      if (ids.has(operationId)) {
        throw new Error('Duplicate operationId ' + operationId)
      }

      ids.add(operationId)
    }
  }

  return new Map(
    [...routes].sort(
      ([, left], [, right]) => left.path.localeCompare(right.path) || left.method.localeCompare(right.method)
    )
  )
}
