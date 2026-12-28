import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apiCatalogResponse } from '../../src/lib/api-catalog.ts'
import { generateApiLinkset } from './generate-api-linkset.mjs'

const site = new URL('https://catalog.example.test/')
const documents = ['/guide/']
const page = new URL(import.meta.url)

test('renders only the public Astro route with its configured site and no environment files', async () => {
  const description = '/llms.txt'
  const result = await generateApiLinkset({ site, page, documents, description }, async (path, options) => {
    assert.equal(path, './src/pages/.well-known/api-catalog.ts')
    assert.deepEqual(options, { configFile: false, envFile: false })
    function GET(context) {
      assert.deepEqual(Object.keys(context), ['site'])
      assert.equal(context.site, site)

      return apiCatalogResponse({ site, documents, description })
    }

    return { module: { GET } }
  })

  assert.deepEqual(Object.keys(result), ['linkset'])
  assert.equal(result.linkset[0].describedby[0].href, new URL(description, site).href)
})

test('rejects missing documentation pages and mismatched links before returning metadata', async () => {
  const load = async () => ({ module: { GET: () => apiCatalogResponse({ site, documents }) } })
  const missing = new URL('./missing-guide.astro', import.meta.url)
  await assert.rejects(generateApiLinkset({ site, page: missing, documents }, load), { code: 'ENOENT' })
  await assert.rejects(generateApiLinkset({ site, page, documents: ['/wrong/'] }, load), /service-doc/u)
  await assert.rejects(generateApiLinkset({ site, page, documents, description: '/llms.txt' }, load), /describedby/u)
})
