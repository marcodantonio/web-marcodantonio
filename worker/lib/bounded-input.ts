import { z } from 'astro/zod'
import { discardBody } from './http-adapters'
import { inputLimit } from './input-limit'
import { isInputObject } from './input-validation'
import { parseJsonInput } from './json-input'

const jsonObjectSchema = z.custom<Record<string, unknown>>(isInputObject)

/** Stop reading at the byte ceiling even when Content-Length is missing or inaccurate. */
export async function readJsonObject(request: Request, maxBytes: number): Promise<Record<string, unknown> | undefined> {
  const limit = inputLimit(maxBytes, request.headers.get('Content-Length'))

  if (!request.body || limit.oversized) {
    return
  }

  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxBytes)
  let size = 0

  try {
    while (true) {
      const chunk = await reader.read()

      if (chunk.done) {
        break
      }

      if (!limit.accept(chunk.value)) {
        discardBody(reader)

        return
      }

      bytes.set(chunk.value, size)
      size += chunk.value.byteLength
    }

    return parseJsonInput(bytes.subarray(0, size), jsonObjectSchema)
  } catch {
    return
  } finally {
    reader.releaseLock()
  }
}
