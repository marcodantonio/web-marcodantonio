import { test } from 'node:test'
import { assertSchemaCompatibility, assertZodImports } from './astro-zod.mjs'
import { requestSchema } from './test-site.mjs'

test('Worker, client, tooling and tests use the public Astro Zod export', assertZodImports)

test('offline tooling can use the same schema and error constructors as the Worker', () => {
  assertSchemaCompatibility(requestSchema, null)
})
