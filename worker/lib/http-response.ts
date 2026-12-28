import { compactError, finalizeResponse } from './http-adapters'
import { applyHttpSecurity } from './http-security'

type JsonContext<S extends number> = {
  header(name: string, value: string): void
  json(body: unknown, status: S): Response
}

type ResponsePolicy = Omit<Parameters<typeof applyHttpSecurity>[1], 'secure'>

function privateJson(response: Response) {
  const { headers } = response
  headers.set('Cache-Control', 'no-store')
  headers.delete('CDN-Cache-Control')
  headers.delete('Cloudflare-CDN-Cache-Control')
  headers.delete('Surrogate-Control')

  return response
}

/** Private JSON replies retain caller headers, including cookies and retry hints. */
export function json(body: unknown, status = 200, headers?: HeadersInit) {
  return privateJson(Response.json(body, { status, headers: headers ?? {} }))
}

/** Keep the public body separate from status and preserve each router's pending headers. */
export function respondError<S extends number>(
  failure: { status: S; body: object },
  destination: JsonContext<S> | { headers?: HeadersInit | undefined }
) {
  if ('json' in destination) {
    destination.header('Cache-Control', 'no-store')

    return privateJson(destination.json(failure.body, failure.status))
  }

  return json(failure.body, failure.status, destination.headers)
}

/** Keep the legacy code alongside the common public error fields. */
export function failure(code: string, status: number, headers?: HeadersInit) {
  return respondError(compactError(status, code), { headers })
}

/** Upstream responses and redirects may have immutable headers. Keep cookies and streams intact. */
export function secureResponse(request: Request, response: Response, policy: ResponsePolicy) {
  const headers = new Headers(response.headers)
  applyHttpSecurity(headers, { ...policy, secure: request.url.startsWith('https://') })

  return finalizeResponse(request, response, headers)
}
