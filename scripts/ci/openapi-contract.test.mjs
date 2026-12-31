import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { apiCatalogResponse } from '../../src/lib/api-catalog.ts'
import { generateApiLinkset } from './generate-api-linkset.mjs'
import { validateApiLinkset } from './validate-api-linkset.mjs'
import { validateOpenApi } from './validate-openapi.mjs'
import { assertPublicCatalog, buildContract, validateEndpoints } from '../openapi/contract.mjs'
import { readWorkerRoutes } from '../openapi/routes.mjs'

const source = await readFile(new URL('../../worker/api.ts', import.meta.url), 'utf8')
const { openapi, catalog } = await buildContract(source)

test('the offline document covers the explicit Worker operations exactly once', async () => {
  assert.equal(openapi.openapi, '3.1.0')
  assert.equal(await validateOpenApi(openapi, catalog), JSON.stringify(openapi))
  const { paths } = openapi
  assert.ok(paths['/api/health'].get.responses[200])
  assert.ok(!paths['/'])
  const visits = paths['/api/visits']
  const consent = (op) => op.parameters.find(({ name }) => name === 'consent')
  assert.equal(consent(visits.post).required, true)
  assert.equal(consent(visits.delete), undefined)
  assert.equal(visits.delete.requestBody, undefined)
  const codeOf = (status) => visits.post.responses[status].content['application/json'].schema.properties.code
  assert.deepEqual(codeOf(403).enum, ['wrong_origin', 'no_consent'])
  assert.deepEqual(
    [400, 413, 429, 500, 503].map((status) => codeOf(status).const),
    ['validation_error', 'payload_too_large', 'rate_limited', 'internal_error', 'service_unavailable']
  )
  assert.equal(openapi.components.schemas.VisitBatch.properties.events.maxItems, 50)
})

test('describes actual request and response media, rate limits and game constraints', () => {
  const { paths, components } = openapi
  assert.equal(catalog.length, 11)
  const chat = paths['/api/personai'].post
  assert.ok(chat.requestBody.content['application/json'])
  assert.equal(components.schemas.Question.properties.question.maxLength, 500)
  assert.ok(components.schemas.Question.required.includes('turnstileToken'))
  assert.ok(chat.responses[429].headers['Retry-After'])
  assert.ok(paths['/api/contact'].post.requestBody.content['multipart/form-data'])
  assert.ok(paths['/cv/it'].get.responses[200].content['application/pdf'])
  assert.ok(paths['/cv/en'].get.responses[302].headers.Location)
  assert.ok(paths['/api/crowd'].get.responses[101])
  const score = paths['/api/scores'].post
  assert.equal(score.requestBody.content['text/plain'].schema.contentSchema.$ref, '#/components/schemas/ScoreInput')
  assert.equal(score.responses[204].content, undefined)
  assert.equal(paths['/api/scores'].get.parameters[0].name, 'game')
  assert.equal(components.schemas.ScoreInput.oneOf.length, 2)
  const batch = components.schemas.VisitBatch
  assert.ok(batch.required.includes('language'))
  assert.deepEqual([...batch.properties.language.enum].sort(), ['en', 'it'])
  assert.equal(Object.hasOwn(batch.properties, 'lang'), false)
})

test('the static index rejects duplicate, dynamic, missing and additional Worker registrations', async () => {
  const operation = ".post('/api/contact', fetchHandler(sendContact))"
  for (const replacement of [
    operation + operation,
    '.post(dynamicPath, fetchHandler(sendContact))',
    ".get('/api/new', read)" + operation,
    ".put('/api/contact', fetchHandler(sendContact))",
    '',
  ]) {
    const changed = source.replace(operation, replacement)
    assert.notEqual(changed, source)
    await assert.rejects(buildContract(changed))
  }
  assert.throws(() =>
    readWorkerRoutes(
      "function createRoutes(cache) { return new NativeRouter().use('*', refuseOtherSites()).use('*', siteGuard(cache))[method]('/api/x', send) }"
    )
  )
})

test('extra metadata or nested links must not disclose the private inventory', () => {
  const result = {
    name: 'Portfolio',
    description: 'CV',
    homepage: '/',
    languages: ['/'],
    contact: 'contact@example.test',
    linkset: [{ anchor: '/', 'service-doc': [{ href: '/docs/api', type: 'text/html' }] }],
    endpoints: [{ method: 'GET', path: '/cv/it', description: 'CV' }],
    links: {
      apiCatalog: '/.well-known/api-catalog',
      serviceDoc: '/docs/api',
      robotsTxt: '/robots.txt',
      securityTxt: '/security.txt',
      sitemap: '/sitemap.xml',
    },
    discovery: [
      { rel: 'api-catalog', href: '/.well-known/api-catalog', type: 'application/linkset+json' },
      { rel: 'service-doc', href: '/docs/api', type: 'text/html' },
    ],
    webmcp: [],
  }

  assertPublicCatalog(result)
  assert.throws(() => assertPublicCatalog({ ...result, openapi }), /Unexpected public API metadata/u)
  assert.throws(
    () => assertPublicCatalog({ ...result, links: { ...result.links, extra: '/api/contact' } }),
    /Unexpected public API metadata/u
  )
  assert.throws(() => assertPublicCatalog({ ...result, description: 'Read /api/scores' }), /Private Worker route/u)
  assert.throws(() => assertPublicCatalog({ ...result, contact: { paths: [] } }), /metadata/u)
  const discovery = [...result.discovery, { rel: 'service-desc', href: '/openapi.json', type: 'application/json' }]
  assert.throws(() => assertPublicCatalog({ ...result, discovery }), /discovery/u)
})

const site = new URL('https://catalog.example.test/')
const documents = ['/guide/']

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
    function createRoutes(cache) { return new NativeRouter().use('*', refuseOtherSites()).use('*', siteGuard(cache)).get('/cv/it', sendCv).post('/api/other', send) }
  `
  const endpoint = { method: 'GET', path: new URL('/cv/it', site).href, description: 'CV' }
  validateEndpoints([endpoint], site, source)
  assert.throws(() => validateEndpoints([{ ...endpoint, method: 'POST' }], site, source), /Worker route/u)
  const foreign = { ...endpoint, path: 'https://other.test/cv/it' }
  assert.throws(() => validateEndpoints([foreign], site, source), /local URL/u)
  assert.throws(() => validateEndpoints([endpoint, endpoint], site, source), /Duplicate API route/u)
})

test('passes the public response through the linkset generator without adding private metadata', async () => {
  const description = '/llms.txt'
  const result = await generateApiLinkset(
    { site, page: new URL(import.meta.url), documents, description },
    async () => ({ module: { GET: () => apiCatalogResponse({ site, documents, description }) } })
  )
  assert.deepEqual(Object.keys(result), ['linkset'])
  assert.equal(result.linkset[0].describedby[0].href, new URL(description, site).href)
})
