import { test } from 'node:test'
import { z } from 'astro/zod'
import { assertSchemaCompatibility, assertZodImports } from './astro-zod.mjs'

test('Worker, client, tooling and tests use the public Astro Zod export', assertZodImports)

test('offline tooling can use the same schema and error constructors as the Worker', () => {
  const schema = z.strictObject({ name: z.string() })
  assertSchemaCompatibility(schema, {})
})
