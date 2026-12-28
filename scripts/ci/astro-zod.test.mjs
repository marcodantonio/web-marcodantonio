import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { z, ZodError, ZodType } from 'astro/zod'
import ts from 'typescript'

test('Worker, client, tooling and tests use the public Astro Zod export', () => {
  const unexpected = []

  for (const file of globSync('{scripts,src,tests,worker}/**/*.{mjs,ts,tsx}')) {
    const source = readFileSync(file, 'utf8')

    if (!source.includes('zod') && !source.includes('astro:schema')) {
      continue
    }

    // Include type-only and lazy imports without executing any of these modules.
    for (const { fileName } of ts.preProcessFile(source, true, true).importedFiles) {
      if (/^(?:zod(?:\/|$)|astro:(?:schema|zod)$)/u.test(fileName)) {
        unexpected.push(file + ' imports ' + fileName)
      }
    }
  }

  assert.deepEqual(unexpected, [])
})

test('offline tooling can use the same schema and error constructors as the Worker', () => {
  const schema = z.strictObject({ name: z.string() })
  const result = schema.safeParse({})

  assert.equal(z.ZodType, ZodType)
  assert.equal(z.ZodError, ZodError)
  assert.ok(schema instanceof ZodType)
  // Zod checks traits for instanceof, even across separate copies of the package.
  assert.equal(schema.constructor, z.ZodObject)
  assert.ok(!result.success && result.error instanceof ZodError)
  assert.equal(z.toJSONSchema(schema, { target: 'openapi-3.0' }).type, 'object')
})
