import assert from 'node:assert/strict'
import { test } from 'node:test'
import { components, operations } from '../openapi/operation.mjs'

test('JSON failures require only the canonical error fields for code and message', () => {
  let checked = 0

  for (const { operation } of operations) {
    for (const [status, response] of Object.entries(operation.responses)) {
      const body = response.content?.['application/json']?.schema

      // Readiness answers 503 with its own body, not with an error.
      if (Number(status) < 400 || !body || body.$ref?.endsWith('/Readiness')) {
        continue
      }

      const schema = body.$ref ? components.schemas[body.$ref.split('/').at(-1)] : body

      assert.ok(!Object.hasOwn(schema.properties, 'error'))
      for (const key of ['code', 'message']) {
        assert.ok(schema.required.includes(key))
        assert.equal(schema.properties[key].type, 'string')
      }

      checked++
    }
  }

  assert.ok(checked > 0)
})
