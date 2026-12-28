#!/usr/bin/env node
import { readFile } from 'node:fs/promises'
import { generateApiCatalog } from './ci/generate-api-catalog.mjs'
import { generateOpenApi } from './ci/generate-openapi.mjs'
import { checkDocumentedEndpoints } from './ci/openapi-docs.mjs'
import { assertApiCoverage } from './ci/validate-api-catalog.mjs'
import { validateOpenApi } from './ci/validate-openapi.mjs'
import { operations, components } from './openapi/operation.mjs'
import { readWorkerRoutes } from './openapi/routes.mjs'

/** Independently index registrations and documented operations before constructing path objects. */
export async function buildContract(source) {
  const worker = await readWorkerRoutes(source)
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
      title: "Marco D'Antonio portfolio",
      version: '1.0.0',
      description: 'Local contract for explicit Worker operations. Discovery is limited to the public linkset.',
    },
    paths,
    components,
  }

  return { openapi, catalog }
}

/** Test imports validate in memory. Only the CLI writes a local artifact. */
export async function verifyOpenApiContract(write = false) {
  const source = await readFile(new URL('../worker/api.ts', import.meta.url), 'utf8')
  const { openapi, catalog } = await buildContract(source)
  await checkDocumentedEndpoints(catalog)

  if (write) {
    await generateOpenApi({ openapi }, catalog)
  } else {
    await validateOpenApi(openapi, catalog)
  }
}

if (import.meta.main) {
  await verifyOpenApiContract(true)
}
