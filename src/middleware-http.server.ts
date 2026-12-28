import type { APIContext, MiddlewareHandler } from 'astro'
import { finalizeResponse } from '../worker/lib/http-adapters'

/** Apply HEAD semantics after page-specific middleware. Static builds have no incoming HTTP request. */
export const finalizeHttp = (async (
  context: Pick<APIContext, 'isPrerendered' | 'request'>,
  next: () => Promise<Response>
) => {
  const response = await next()

  return context.isPrerendered ? response : finalizeResponse(context.request, response)
}) satisfies MiddlewareHandler
