import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runnerImport } from 'vite'
import { operations } from '../openapi/operation.mjs'
import { readWorkerRoutes } from '../openapi/routes.mjs'
import { verifyOpenApiContract } from '../verify-openapi-contract.mjs'
import { generateApiCatalog } from './generate-api-catalog.mjs'
import { generateApiLinkset } from './generate-api-linkset.mjs'
import { assertApiCoverage, indexApiCatalog } from './validate-api-catalog.mjs'
import { localPath } from './validate-api-linkset.mjs'

// Publication is opt-in. The Worker also serves endpoints outside the discovery contract.
const publicRoutes = indexApiCatalog([
  { method: 'post', path: '/api/personai' },
  { method: 'get', path: '/cv/it' },
  { method: 'get', path: '/cv/en' },
])

/** Inspect the advertised subset of ROUTES without importing Cloudflare bindings or invoking handlers. */
export function validateEndpoints(endpoints, site, source) {
  const worker = readWorkerRoutes(source)

  const advertised = generateApiCatalog(
    endpoints.map(({ method, path, description }) => {
      assert.equal(method, method.toUpperCase())
      assert.ok(typeof description === 'string' && description.trim(), 'Missing endpoint description')

      return { method: method.toLowerCase(), path: localPath(path, site) }
    })
  )

  for (const key of advertised.keys()) {
    assert.ok(worker.has(key), 'Missing Worker route for ' + key)
    assert.ok(publicRoutes.has(key), 'Unexpected public endpoint ' + key)
  }

  return advertised
}

/** Do not allow extra inventories or local-only addresses inside discovery metadata. */
export function assertPublicCatalog(result) {
  function fields(value, allowed) {
    assert.deepEqual(Object.keys(value).sort(), allowed.sort(), 'Unexpected public API metadata')
  }

  function strings(values) {
    assert.ok(
      values.every((value) => typeof value === 'string'),
      'Unexpected structured metadata'
    )
  }

  fields(result, [
    'name',
    'description',
    'homepage',
    'languages',
    'contact',
    'links',
    'endpoints',
    'discovery',
    'webmcp',
    'linkset',
  ])

  strings([result.name, result.description, result.homepage, result.contact, ...result.languages])
  strings(Object.values(result.links))
  fields(result.links, ['apiCatalog', 'serviceDoc', 'robotsTxt', 'securityTxt', 'sitemap'])
  fields(result.linkset[0], ['anchor', 'service-doc'])

  for (const link of result.linkset[0]['service-doc']) {
    fields(link, ['href', 'type'])
  }

  for (const endpoint of result.endpoints) {
    strings(Object.values(endpoint))
    fields(endpoint, ['method', 'path', 'description'])
  }

  const links = [
    { rel: 'api-catalog', href: result.links.apiCatalog, type: 'application/linkset+json' },
    { rel: 'service-doc', href: result.links.serviceDoc, type: 'text/html' },
  ]
  assert.deepEqual(new Set(result.discovery), new Set(links), 'Unexpected public discovery links')

  for (const tool of result.webmcp) {
    strings(Object.values(tool))
    fields(tool, ['name', 'description'])
  }

  const metadata = JSON.stringify(result)

  for (const { method, path } of operations) {
    if (!publicRoutes.has(method + ' ' + path)) {
      assert.ok(!metadata.includes(path), 'Private Worker route in public metadata')
    }
  }
}

/** Compare the portfolio's published catalog with its page and Worker sources. */
export async function checkApiCatalog() {
  const { module: profile } = await runnerImport('./src/site.ts', { configFile: false, envFile: false })
  const site = new URL(profile.SITE_URL)
  const result = await generateApiLinkset({ site, page: 'src/pages/docs/api.astro', documents: ['/docs/api'] })
  assertPublicCatalog(result)
  assert.equal(result.homepage, site.href)
  assert.equal(localPath(result.links.apiCatalog, site), '/.well-known/api-catalog')
  assert.equal(localPath(result.links.serviceDoc, site), '/docs/api')
  const advertised = validateEndpoints(result.endpoints, site, await readFile('worker/api.ts', 'utf8'))
  assertApiCoverage(publicRoutes, advertised)
  await verifyOpenApiContract(import.meta.main)
}

if (import.meta.main) {
  await checkApiCatalog()
  console.log('Public API catalog and local OpenAPI contract verified')
}
