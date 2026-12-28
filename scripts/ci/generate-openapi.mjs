import { Buffer } from 'node:buffer'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { validateOpenApi } from './validate-openapi.mjs'

/** Validate the complete local contract before replacing the generated file. */
export async function generateOpenApi(openapi, catalog, directory = 'tmp/openapi') {
  const json = await validateOpenApi(openapi, catalog)

  if (directory === null) {
    return
  }

  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'openapi.json'), JSON.stringify(JSON.parse(json), null, 2) + '\n')
  console.log(`openapi: ${catalog.length} operations, ${Buffer.byteLength(json)} bytes`)
}
