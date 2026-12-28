import { apiError } from './api-error'

/** Public code only, with retry and cache policy left to the transport. */
export function compactError(status: number, code: string) {
  const failure = apiError(status, { code })

  return { status: failure.status, body: { error: failure.error.code } }
}

/** Preserve explicit details, including null, on envelope endpoints. */
export function envelopeError(status: number, code: string, message: string, details?: unknown) {
  const failure = apiError(status, { code, message }, details)

  return { status: failure.status, body: { success: false, error: failure.error } }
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
  const { message: error, ...rest } = failure.error

  return { status: failure.status, body: { error, ...rest } }
}

/** A tee can wait for its other reader. Cleanup must never delay or replace the HTTP result. */
export function discardBody(source: { cancel(): Promise<unknown> }) {
  void source.cancel().catch(() => undefined)
}

/** Apply the final headers once. HEAD keeps the selected status and metadata, never the body. */
export function finalizeResponse(request: Request, response: Response, headers?: Headers) {
  const head = request.method === 'HEAD'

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
