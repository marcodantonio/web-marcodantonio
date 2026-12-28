import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { locale } from '../../src/i18n/locales.ts'
import { routeSegments } from '../../worker/lib/route-path.ts'
import { routePolicy, routeSource } from '../../worker/lib/route-policy.ts'
import { resolveRoute } from '../../worker/lib/route-selection.ts'
import { buildContract } from '../openapi/contract.mjs'
import { validateOpenApi } from './validate-openapi.mjs'

const { name } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
const profiles = {
  ameliepetrillo: ['ameliepetrillo.marcodantonio.com', 'it'],
  'aircheck-saas': ['aircheck.marcodantonio.com', 'it'],
  web: ['audio.marcodantonio.com', 'en'],
  portfolio: ['marcodantonio.it', 'it'],
}

const [host, fallback] = profiles[name]

test('real language preferences use the site fallback only when no supported language matches', () => {
  for (const language of locale.languages) {
    assert.equal(locale.detect('zz, ' + language.toUpperCase() + '-XY'), language)
    assert.equal(locale.resolve(language), language)
    assert.equal(locale.detect(language + ';q=0'), fallback)
  }

  assert.equal(locale.detect(null), fallback)
  assert.equal(locale.resolve('unknown'), fallback)
  assert.equal(locale.detect('it;q=0, en-US'), 'en')
  assert.equal(locale.detect('en;q=0, it-IT'), 'it')
})

test('the local contract and real route policy agree on health and visit operations', async () => {
  const { openapi, catalog } = await buildContract()
  const origin = 'https://' + host
  await validateOpenApi(openapi, catalog)
  const health = name === 'aircheck-saas' ? '/api/healthz' : '/api/health'
  const entries = [health, '/api/visits'].flatMap((path) =>
    Object.entries(openapi.paths[path])
      .filter(([, operation]) => operation.operationId)
      .map(([method, operation]) => ({
        method: method.toUpperCase(),
        segments: routeSegments(path),
        id: operation.operationId,
        path,
      }))
  )
  const routes = {}

  for (const entry of entries) {
    routes[entry.path] ??= {}
    routes[entry.path][entry.method] = entry
  }

  const source = { ...routeSource, routes: routeSource.kind === 'exact' ? routes : entries }

  function dispatch(path, method) {
    return resolveRoute(new Request(origin + path, { method }), source, routePolicy)
  }

  for (const path of ['/api//visits', '/api/visits/', '/api%2Fvisits', '/api%5Cvisits', '/api/%2576isits']) {
    assert.deepEqual(dispatch(path, 'POST').failure, { status: 404 })
  }

  const encoded = dispatch('/%61pi/%76isits?q=a%2Fb&q=two+words', 'POST')
  assert.equal(encoded.endpoint?.route.id, openapi.paths['/api/visits'].post.operationId)
  assert.deepEqual(encoded.url.searchParams.getAll('q'), ['a/b', 'two words'])

  for (const [path, method] of [
    [health, 'GET'],
    ['/api/visits', 'POST'],
    ['/api/visits', 'DELETE'],
  ]) {
    const id = openapi.paths[path][method.toLowerCase()].operationId
    assert.ok(id)
    assert.equal(dispatch(path, method).endpoint?.route.id, id)
  }

  assert.equal(dispatch('/api/missing', 'GET').failure.status, 404)
  assert.deepEqual(dispatch(health, 'PATCH').failure, { status: 405, allow: 'GET, HEAD' })
  const head = dispatch(health, 'HEAD')
  const method = Object.hasOwn(routes[health], 'HEAD') ? 'HEAD' : 'GET'
  assert.equal(head.method, method)
  assert.equal(head.endpoint?.route.id, routes[health][method].id)
})
