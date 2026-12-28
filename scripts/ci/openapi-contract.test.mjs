import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { buildContract } from '../verify-openapi-contract.mjs'
import { validateOpenApi } from './validate-openapi.mjs'
import { assertPublicCatalog } from './check-api-catalog.mjs'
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
  assert.equal(openapi.components.schemas.VisitBatch.properties.events.maxItems, 50)
})

test('describes actual request and response media, rate limits and game constraints', () => {
  const { paths, components } = openapi
  assert.equal(catalog.length, 10)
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
  assert.ok(components.schemas.VisitBatch.required.includes('lang'))
})

test('the static index rejects duplicate, dynamic, missing and additional Worker registrations', async () => {
  for (const entry of [
    "'/api/health': { POST: health }",
    "'/api/new': { GET: health, GET: duplicate }",
    "'/api/new': { GET: read }",
    '[dynamicPath]: { GET: read }',
    "'/api/new': { ...methods }",
  ]) {
    await assert.rejects(buildContract(source.replace("'/api/health':", entry + ", '/api/health':")))
  }

  await assert.rejects(buildContract(source.replace("'/api/contact': { POST:", "'/api/contact': { PUT:")))
  await assert.rejects(buildContract(source.replace("'/api/contact': { POST: sendContact },", '')))
  assert.throws(() => readWorkerRoutes("const ROUTES = { '/api/x': { [method]: send } }"))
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
