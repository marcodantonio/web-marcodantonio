import { Buffer } from 'node:buffer'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validateOpenApi } from './validate-openapi.mjs'

/**
 * Validate all projections before replacing the local contract.
 * @param {{openapi: unknown, shield?: unknown}} documents
 * @param {Parameters<typeof validateOpenApi>[1]} catalog
 * @param {string | null} [directory] Pass null to validate without writing artifacts.
 */
export async function generateOpenApi({ openapi, shield }, catalog, directory = 'tmp/openapi') {
  const json = await validateOpenApi(openapi, catalog)
  const compact = shield === undefined ? undefined : await validateOpenApi(shield, catalog)

  if (compact !== undefined) {
    if (JSON.parse(compact).openapi !== '3.0.3') {
      throw new Error('API Shield requires OpenAPI 3.0.3 for this projection')
    }

    if (Buffer.byteLength(compact) > 200 * 1024) {
      throw new Error('API Shield exceeds the 200 KiB contract budget')
    }
  }

  if (directory === null) {
    return
  }

  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'openapi.json'), JSON.stringify(JSON.parse(json), null, 2) + '\n')
  console.log(`openapi: ${catalog.length} operations, ${Buffer.byteLength(json)} bytes`)

  if (compact !== undefined) {
    await writeFile(join(directory, 'api-shield.json'), compact)
    console.log(`api-shield: ${catalog.length} operations, ${Buffer.byteLength(compact)} bytes`)
  }
}
