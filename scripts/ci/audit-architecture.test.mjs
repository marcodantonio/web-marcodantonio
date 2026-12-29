import assert from 'node:assert/strict'
import { test } from 'node:test'
import { architectureSignals, summarizeArchitecture } from './audit-architecture.mjs'

test('keeps server and browser review categories separate and in inventory order', () => {
  const code = 'const price = await fetch(url); const status = payload as unknown'
  assert.deepEqual(architectureSignals('client', code), [
    'direct-fetch',
    'client-money-calculation',
    'client-date-or-state-rule',
    'unsafe-cast',
  ])
  assert.deepEqual(architectureSignals('server', code), ['state-or-money-rule', 'unsafe-cast'])
  assert.deepEqual(architectureSignals('repository', code), [])
  assert.deepEqual(architectureSignals('server', '/* as any */\n// as unknown'), [])
  assert.deepEqual(architectureSignals('server', 'SELECT tenantId, token FROM example'), [
    'db-query',
    'auth-or-tenant-boundary',
    'secret-or-external-integration',
  ])
  assert.deepEqual(architectureSignals('client', 'skipAuth(); req.json().catch(() => ({}))'), [
    'client-security-bypass',
    'fallback-json',
  ])
})

test('reports file counts and categories without retaining paths or source contents', () => {
  const report = summarizeArchitecture([
    { area: 'client', text: 'fetch(privateSample); fetch(privateSample)' },
    { area: 'server', text: 'const token = privateSample' },
    { area: 'server', text: 'const port = 1' },
  ])
  assert.deepEqual(report, {
    client: { files: 1, review: 1, signals: { 'direct-fetch': 1 } },
    server: { files: 2, review: 1, signals: { 'secret-or-external-integration': 1 } },
  })
  assert.ok(!JSON.stringify(report).includes('privateSample'))
})
