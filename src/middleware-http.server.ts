import type { APIContext, MiddlewareHandler } from 'astro'
import { finalizeResponse } from '../worker/lib/http-adapters'

/** Apply HEAD semantics after page-specific middleware. Static builds have no incoming HTTP request. */
export const finalizeHttp = (async (
  context: Pick<APIContext, 'isPrerendered' | 'request'>,
  next: () => Promise<Response>
) => {
  if (context.isPrerendered) {
    return next()
  }

  // A downstream rewrite can replace the request before the response returns.
  const request = context.request
  const response = await next()

  return finalizeResponse(request, response)
}) satisfies MiddlewareHandler

/** Match the exact media type before applying HTML-only response policies. */
export function isHtmlResponse(response: Response) {
  return response.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase() === 'text/html'
}
