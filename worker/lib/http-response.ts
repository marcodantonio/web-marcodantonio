import { compactError, finalizeResponse } from './http-adapters'
import { applyHttpSecurity } from './http-security'

type ResponsePolicy = Omit<Parameters<typeof applyHttpSecurity>[1], 'secure'>

/** Private JSON replies retain caller headers, including cookies and retry hints. */
export function json(body: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers)
  responseHeaders.set('Cache-Control', 'no-store')

  return Response.json(body, { status, headers: responseHeaders })
}

/** Expose only the code on endpoints with a compact error body. */
export function failure(code: string, status: number, headers?: HeadersInit) {
  const response = compactError(status, code)

  return json(response.body, response.status, headers)
}

/** Upstream responses and redirects may have immutable headers. Keep cookies and streams intact. */
export function secureResponse(request: Request, response: Response, policy: ResponsePolicy) {
  const headers = new Headers(response.headers)
  applyHttpSecurity(headers, { ...policy, secure: request.url.startsWith('https://') })

  return finalizeResponse(request, response, headers)
}
