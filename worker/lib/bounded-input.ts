import { inputLimit } from './input-limit'
import { decodeJson } from './json-input'

const jsonObjectSchema = {
  parse(bytes: Uint8Array): Record<string, unknown> | undefined {
    const value = decodeJson(bytes)

    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return
    }

    return value as Record<string, unknown>
  },
}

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
        await reader.cancel()

        return
      }

      bytes.set(chunk.value, size)
      size += chunk.value.byteLength
    }

    return jsonObjectSchema.parse(bytes.subarray(0, size))
  } catch {
    return
  } finally {
    reader.releaseLock()
  }
}
