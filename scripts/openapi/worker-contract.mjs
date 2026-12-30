import { readFile } from 'node:fs/promises'
import { operations, components } from './operation.mjs'
import { readWorkerRoutes } from './routes.mjs'
import { generateApiCatalog } from '../ci/generate-api-catalog.mjs'
import { assertApiCoverage } from '../ci/validate-api-catalog.mjs'

/** Independently index registrations and documented operations before constructing path objects. */
export async function buildWorkerContract(source, title) {
  const workerSource = source ?? (await readFile(new URL('../../worker/api.ts', import.meta.url), 'utf8'))
  const worker = await readWorkerRoutes(workerSource)
  const entries = generateApiCatalog(operations)
  assertApiCoverage(worker, entries)
  const catalog = []
  const paths = {}

  for (const { method, path } of worker.values()) {
    const operationId = method + path.replaceAll('/', '_')
    catalog.push({ method, path, operationId })
    paths[path] ??= {}
    paths[path][method] = { operationId, ...entries.get(method + ' ' + path).operation }
  }

  const openapi = {
    openapi: '3.1.0',
    info: {
      title,
      version: '1.0.0',
      description: 'Local contract for explicit Worker operations. Discovery is limited to the public linkset.',
    },
    paths,
    components,
  }

  return { openapi, catalog }
}
