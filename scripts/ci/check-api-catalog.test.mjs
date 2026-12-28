import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apiCatalogResponse } from '../../src/lib/api-catalog.ts'
import { validateApiLinkset } from './validate-api-linkset.mjs'
import { checkApiCatalog, validateEndpoints } from './check-api-catalog.mjs'

const site = new URL('https://catalog.example.test/')
const documents = ['/guide/']

test('checks the Astro catalog route against the site sources', async () => {
  await checkApiCatalog()
})

test('rejects duplicate, foreign or missing documentation links and incorrect response types', async () => {
  const check = (paths) => validateApiLinkset(apiCatalogResponse({ site, documents: paths }), site, documents)
  await assert.rejects(check(['/guide/', '/guide/']), /Duplicate service-doc/u)
  await assert.rejects(check(['https://other.example.test/guide/']), /local URL/u)
  await assert.rejects(check(['/other/']), /service-doc/u)
  const body = await apiCatalogResponse({ site, documents }).json()
  await assert.rejects(validateApiLinkset(Response.json(body), site, documents), /linkset response/u)
  body.linkset[0].anchor = 'https://other.example.test/'
  const foreign = Response.json(body, { headers: { 'Content-Type': 'application/linkset+json' } })
  await assert.rejects(validateApiLinkset(foreign, site, documents), /anchor/u)
})

test('checks the advertised method on its own Worker route, ignoring comments and unrelated handlers', () => {
  const source = `
    // '/cv/it': { POST: sendCv }
    const ROUTES = { '/cv/it': { GET: sendCv }, '/api/other': { POST: send } }
  `
  const endpoint = { method: 'GET', path: new URL('/cv/it', site).href, description: 'CV' }
  validateEndpoints([endpoint], site, source)
  assert.throws(() => validateEndpoints([{ ...endpoint, method: 'POST' }], site, source), /Worker route/u)
  const foreign = { ...endpoint, path: 'https://other.test/cv/it' }
  assert.throws(() => validateEndpoints([foreign], site, source), /local URL/u)
  assert.throws(() => validateEndpoints([endpoint, endpoint], site, source), /Duplicate API route/u)
})
