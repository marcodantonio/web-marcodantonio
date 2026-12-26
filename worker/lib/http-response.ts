import { apiError } from './api-error'

/** Private JSON replies retain caller headers, including cookies and retry hints. */
export function json(body: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers)
  responseHeaders.set('Cache-Control', 'no-store')

  return Response.json(body, { status, headers: responseHeaders })
}

/** Expose only the code on endpoints with a compact error body. */
export function failure(code: string, status: number, headers?: HeadersInit) {
  const response = apiError(status, { code })

  return json({ error: response.error.code }, response.status, headers)
}
