import { isInputObject } from './input-validation.ts'

type HttpError = { code?: string; message?: string; compact?: true }

/** Decode public fields only. An explicit code takes precedence over a legacy string diagnostic. */
export function decodeHttpError(payload: unknown): HttpError | null {
  if (!isInputObject(payload)) {
    return null
  }

  const publicCode = payload['code']
  const publicMessage = payload['message']

  if (typeof publicCode === 'string' && publicCode.trim() && typeof publicMessage === 'string') {
    return { code: publicCode.trim(), message: publicMessage }
  }

  const error = payload['error']
  const nested = isInputObject(error)
  const fields = nested ? error : payload
  const code = Object.hasOwn(fields, 'code') ? fields['code'] : undefined
  const message = nested ? fields['message'] : error

  if (
    nested &&
    ((code !== undefined && typeof code !== 'string') || (message !== undefined && typeof message !== 'string'))
  ) {
    return null
  }

  if (!nested && !Object.hasOwn(payload, 'code') && typeof error === 'string' && /^[a-z][a-z0-9_]*$/u.test(error)) {
    return { code: error, compact: true }
  }

  const result: HttpError = {}

  if (typeof code === 'string' && code.trim()) {
    result.code = code.trim()
  }

  if (typeof message === 'string') {
    result.message = message
  }

  return result.code !== undefined || result.message !== undefined ? result : null
}

/** Read the body once, leaving the choice of a local fallback to the endpoint. */
export async function readHttpError(response: Response) {
  try {
    return decodeHttpError(await response.json())
  } catch {
    return null
  }
}

const transient = new Set([502, 503, 504])

/** One deadline per attempt, including consumption of the response body. */
export function requestSignal(caller?: AbortSignal | null): AbortSignal {
  caller?.throwIfAborted()
  const deadline = AbortSignal.timeout(10_000)

  return caller ? AbortSignal.any([caller, deadline]) : deadline
}

/** Only the endpoint knows how to interpret an error body. */
export async function requireOk(
  response: Response,
  message: string | ((response: Response) => Promise<string>)
): Promise<Response> {
  if (!response.ok) {
    throw new Error(typeof message === 'string' ? message : await message(response))
  }

  return response
}

/** Each attempt has its own deadline. Caller cancellation applies to both. */
export async function requestWithTimeout(
  init: RequestInit,
  send: (signal: AbortSignal) => Promise<Response>
): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase()
  let retry = method === 'GET' || method === 'HEAD'

  for (;;) {
    const signal = requestSignal(init.signal)
    let response: Response

    try {
      response = await send(signal)
    } catch (error) {
      init.signal?.throwIfAborted()

      if (!retry || !(signal.aborted || error instanceof TypeError)) {
        throw error
      }

      retry = false
      continue
    }

    if (!retry || !transient.has(response.status) || response.headers.has('Retry-After')) {
      return response
    }

    retry = false
    await response.body?.cancel()
  }
}
