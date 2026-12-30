import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validateEndpoints } from '../openapi/contract.mjs'

test('a Worker handler alone cannot opt a route into the public discovery document', () => {
  const site = new URL('https://catalog.example.test/')
  const source =
    "function createDispatch(cache) { const routes = new NativeRouter().use('*', siteGuard(cache)).post('/api/visits', saveVisits);return routes.handler({}) }"
  const endpoint = { method: 'POST', path: new URL('/api/visits', site).href, description: 'Visits' }
  assert.throws(() => validateEndpoints([endpoint], site, source), /Unexpected public endpoint/u)
})
