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

export function httpFailure<S extends number>(
  status: S,
  code: string,
  message = publicMessages.get(status) ?? 'Request failed.',
  requestId?: string,
  details?: unknown
) {
  const fields = { code, message, ...(requestId === undefined ? {} : { requestId }) }
  const failure = apiError(status, fields, details)
  return { status: failure.status, body: failure.error }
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

/** Append repeated fields, replace ordinary fields and explicitly clear an unset field. */
export function updateResponseHeader(headers: Headers, name: string, value: string | undefined, append = false) {
  if (value === undefined) {
    headers.delete(name)
  } else if (append) {
    headers.append(name, value)
  } else {
    headers.set(name, value)
  }
}

/** Fetch requires a bodyless response even for empty preflight text. */
export function responseText(value: string, status: number) {
  return value === '' && (status === 204 || status === 205 || status === 304) ? null : value
}

/** Preserve existing escapes on ASCII redirects and encode non-Latin-1 header values. */
export function redirectLocation(location: string | URL) {
  const target = String(location)

  return /[\u0100-\u{10ffff}]/u.test(target) ? encodeURI(target) : target
}

/** Include responses produced outside the API router. Never reconstruct a WebSocket upgrade. */
export function finishWorkerResponse(request: Request, response: Response) {
  if (response.status === 101) {
    return response
  }

  if (response.status >= 400 && response.status !== 405) {
    const headers = new Headers(response.headers)
    preventStorage(headers)

    return finalizeResponse(request, response, headers)
  }

  return finalizeResponse(request, response)
}

/** Set-Cookie is a list of independent fields. Expires may contain a comma. */
function cookieScope(cookie: string) {
  const [pair, ...attributes] = cookie.split(';')
  const index = pair!.indexOf('=')
  if (index < 1) return cookie
  let domain = ''
  let path = ''
  let partitioned = false
  for (const field of attributes) {
    const separator = field.indexOf('=')
    const name = (separator < 0 ? field : field.slice(0, separator)).trim().toLowerCase()
    const value = separator < 0 ? '' : field.slice(separator + 1).trim()
    if (name === 'domain') domain = value.toLowerCase().replace(/^\./u, '')
    if (name === 'path') path = value
    if (name === 'partitioned') partitioned = true
  }
  return JSON.stringify([pair!.slice(0, index).trim(), domain, path, partitioned])
}

/** Overlay middleware fields, or inherit a previous response without restoring obsolete credentials. */
export function mergeResponseHeaders(target: Headers, source: Headers, mode: 'overlay' | 'inherit' = 'overlay') {
  if (target === source) return
  for (const [name, value] of source) {
    if (name === 'set-cookie') continue
    if (mode === 'inherit' && (name === 'content-length' || name === 'content-type')) continue
    target.set(name, value)
  }
  const incoming = source.getSetCookie()
  if (!incoming.length) return
  const cookies = new Map<string, string>()
  for (const cookie of target.getSetCookie()) cookies.set(cookieScope(cookie), cookie)
  const existing = mode === 'inherit' ? new Set(cookies.keys()) : undefined
  for (const cookie of incoming) {
    const key = cookieScope(cookie)
    if (!existing?.has(key)) cookies.set(key, cookie)
  }
  target.delete('Set-Cookie')
  for (const cookie of cookies.values()) target.append('Set-Cookie', cookie)
}
