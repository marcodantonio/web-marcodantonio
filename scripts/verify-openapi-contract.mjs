#!/usr/bin/env node
import { generateOpenApi } from './ci/generate-openapi.mjs'
import { checkDocumentedEndpoints } from './ci/openapi-docs.mjs'
import { buildContract } from './openapi/contract.mjs'

/** Validate the site contract in memory. Only the CLI replaces local artifacts. */
export async function verifyOpenApiContract(write = false) {
  const { openapi, shield, catalog, documentation, afterWrite } = await buildContract()
  await checkDocumentedEndpoints(catalog, documentation)
  await generateOpenApi({ openapi, shield }, catalog, write ? 'tmp/openapi' : null)

  if (write && afterWrite) {
    await afterWrite()
  }
}

if (import.meta.main) {
  await verifyOpenApiContract(true)
}
