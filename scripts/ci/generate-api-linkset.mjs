import { access } from 'node:fs/promises'
import { runnerImport } from 'vite'
import { validateApiLinkset } from './validate-api-linkset.mjs'

/** @typedef {{ GET(context: { site: URL }): Response | Promise<Response> }} CatalogPage */

/**
 * Render the site's discovery route locally, without passing private contract data to Astro.
 * @param {{ site: URL, page: string | URL, documents: readonly string[], description?: string }} options
 * @param {(path: string, options: import('vite').InlineConfig) => Promise<{ module: CatalogPage }>} [load]
 */
export async function generateApiLinkset({ site, page, documents, description }, load = runnerImport) {
  await access(page)
  const { module: catalog } = await load('./src/pages/.well-known/api-catalog.ts', {
    configFile: false,
    envFile: false,
  })
  const response = await catalog.GET({ site })

  return validateApiLinkset(response, site, documents, description)
}
