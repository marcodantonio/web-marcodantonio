import { apiError } from './api-error'
import { preventStorage } from './cache-storage.ts'

const publicMessages = new Map([
  [400, 'Bad request.'],
  [401, 'Unauthorized.'],
  [403, 'Forbidden.'],
  [404, 'Not found.'],
  [405, 'Method not allowed.'],
  [409, 'Conflict.'],
  [413, 'Payload too large.'],
  [415, 'Unsupported media type.'],
  [429, 'Too many requests.'],
  [500, 'Internal server error.'],
  [502, 'Bad gateway.'],
  [503, 'Service unavailable.'],
])

/** Keep the original machine code in error for clients that translate it locally. */
export function compactError(status: number, code: string) {
  const message = publicMessages.get(status) ?? 'Request failed.'
  const failure = apiError(status, { code, message })

  return { status: failure.status, body: { ...failure.error, error: code } }
}

/** Preserve explicit details, including null, on envelope endpoints. */
export function envelopeError(status: number, code: string, message: string, details?: unknown) {
  const failure = apiError(status, { code, message }, details)

  return { status: failure.status, body: { code, message, success: false, error: failure.error } }
}

/** Keep the framework status type and omit empty validation maps. */
export function flatError<S extends number, D extends object>(
  status: S,
  code: string,
  message: string,
  requestId?: string,
  details?: D
) {
  const publicDetails = details && Object.keys(details).length > 0 ? details : undefined
  const fields = { code, message, ...(requestId === undefined ? {} : { requestId }) }
  const failure = apiError(status, fields, publicDetails)

  return { status: failure.status, body: { ...failure.error, error: message } }
}

/** A tee can wait for its other reader. Cleanup must never delay or replace the HTTP result. */
export function discardBody(source: { cancel(): Promise<unknown> }) {
  void source.cancel().catch(() => undefined)
}

/** Apply the final headers once. HEAD keeps the selected status and metadata, never the body. */
export function finalizeResponse(request: Request, response: Response, headers?: Headers) {
  const head = request.method === 'HEAD'

  // Apply after middleware and handler headers, even when Allow was supplied explicitly.
  if (response.status === 405) {
    headers ??= new Headers(response.headers)
    preventStorage(headers)
  }

  if (!headers && (!head || response.body === null)) {
    return response
  }

  if (head && response.body) {
    discardBody(response.body)
  }

  return new Response(head ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: headers ?? response.headers,
  })
}
