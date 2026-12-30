import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { z, ZodError, ZodType } from 'astro/zod'
import ts from 'typescript'

/** Inspect all public Zod imports without running the modules. */
export function assertZodImports() {
  const unexpected = []

  for (const file of globSync('{config,scripts,src,tests,worker}/**/*.{mjs,ts,tsx}')) {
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
}

/** Exercise a real schema with a rejected input and the OpenAPI converter. */
export function assertSchemaCompatibility(schema, invalid) {
  const result = schema.safeParse(invalid)

  assert.equal(z.ZodType, ZodType)
  assert.equal(z.ZodError, ZodError)
  assert.ok(schema instanceof ZodType)
  // Zod checks traits for instanceof, even across separate copies of the package.
  assert.equal(schema.constructor, z.ZodObject)
  assert.ok(!result.success && result.error instanceof ZodError)
  assert.equal(z.toJSONSchema(schema, { target: 'openapi-3.0' }).type, 'object')
}
