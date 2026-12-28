import { checkDiscovery } from '../openapi/contract.mjs'
import { verifyOpenApiContract } from '../verify-openapi-contract.mjs'

/** Check only explicitly published links before validating the complete local contract. */
export async function checkApiCatalog({
  discovery = checkDiscovery,
  verify = verifyOpenApiContract,
  write = false,
} = {}) {
  if (discovery) {
    await discovery()
  }

  await verify(write)
}

if (import.meta.main) {
  await checkApiCatalog({ write: true })
  console.log('API catalog and local OpenAPI contract verified')
}
