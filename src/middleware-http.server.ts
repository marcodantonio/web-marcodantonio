import type { LocalePolicy } from './i18n/locale'
import { preventStorage } from '../worker/lib/cache-storage'
import type { APIContext, MiddlewareHandler } from 'astro'
import { finalizeResponse } from '../worker/lib/http-adapters'

/** Apply HEAD semantics after page-specific middleware. Static builds have no incoming HTTP request. */
export const finalizeHttp = (locale: Pick<LocalePolicy<string>, 'resolve'>) =>
  (async (context: Pick<APIContext, 'isPrerendered' | 'request'>, next: () => Promise<Response>) => {
    if (context.isPrerendered) {
      return next()
    }

    // A downstream rewrite can replace the request before the response returns.
    const request = context.request
    const response = await next()

    if (!isHtmlResponse(response) || (response.status < 400 && response.headers.has('Content-Language'))) {
      return finalizeResponse(request, response)
    }

    // Fetch responses can have immutable headers. Reuse the body stream without buffering it.
    const headers = new Headers(response.headers)

    if (!headers.has('Content-Language')) {
      const language = new URL(request.url).pathname.split('/')[1]
      headers.set('Content-Language', locale.resolve(language))
    }

    if (response.status >= 400) {
      preventStorage(headers)
      headers.set('X-Robots-Tag', 'noindex')
    }

    return finalizeResponse(request, response, headers)
  }) satisfies MiddlewareHandler

/** Match the exact media type before applying HTML-only response policies. */
export function isHtmlResponse(response: Response) {
  return response.headers.get('Content-Type')?.split(';', 1)[0]?.trim().toLowerCase() === 'text/html'
}
