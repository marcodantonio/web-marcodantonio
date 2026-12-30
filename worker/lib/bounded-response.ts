export class BoundedResponseError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'BoundedResponseError'
    this.code = code
  }
}

type BoundedResponseOptions = {
  maxBytes: number
  errorCode: string
}

function contentLength(response: Response): number | null {
  const raw = response.headers.get('content-length')
  if (!raw) return null
  const parsed = Number(raw)
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null
  return parsed
}

export async function readBoundedBytes(response: Response, options: BoundedResponseOptions): Promise<Uint8Array> {
  const declaredLength = contentLength(response)
  if (declaredLength !== null && declaredLength > options.maxBytes) {
    await response.body?.cancel()
    throw new BoundedResponseError(options.errorCode, options.errorCode)
  }

  if (!response.body) return new Uint8Array()

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const result = await reader.read()
      if (result.done) break
      total += result.value.byteLength
      if (total > options.maxBytes) {
        await reader.cancel()
        throw new BoundedResponseError(options.errorCode, options.errorCode)
      }
      chunks.push(result.value)
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined)
    throw error
  } finally {
    reader.releaseLock()
  }

  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export async function readBoundedText(response: Response, options: BoundedResponseOptions): Promise<string> {
  const bytes = await readBoundedBytes(response, options)
  return new TextDecoder().decode(bytes)
}

export async function readBoundedJson<T = unknown>(response: Response, options: BoundedResponseOptions): Promise<T> {
  const text = await readBoundedText(response, options)
  try {
    return JSON.parse(text)
  } catch {
    throw new BoundedResponseError(options.errorCode, options.errorCode)
  }
}
