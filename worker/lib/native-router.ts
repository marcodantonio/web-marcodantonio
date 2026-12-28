import { routeMethod } from './route-path.ts'

type Result<T> = T | Promise<T>
export type Handler<Bindings = Env> = (request: Request, env: Bindings, url: URL) => Result<Response>

type RoutingPolicy<Bindings> = {
  head: 'explicit' | 'implicit'
  methodMismatch: 'not-found' | 'method-not-allowed'
  beforeMatch?: (request: Request, env: Bindings, url: URL) => Result<Response | null | undefined>
  beforeHandler?: (request: Request, env: Bindings, url: URL, method: string) => Result<Response | undefined>
  onHandlerError?: (error: unknown, url: URL) => Response
}

function own<T>(table: Record<string, T>, key: string) {
  return Object.hasOwn(table, key) ? table[key] : undefined
}

/** Dispatch exact Fetch routes. A miss returns null so the site can serve a page or its own 404. */
export function createRouter<Bindings>(
  routes: Record<string, Record<string, Handler<Bindings>>>,
  policy: RoutingPolicy<Bindings>
) {
  return async function dispatch(request: Request, env: Bindings): Promise<Response | null> {
    const url = new URL(request.url)
    const early = await policy.beforeMatch?.(request, env, url)

    // A site may explicitly delegate a page (null). Only undefined continues to the table.
    if (early !== undefined) {
      return early
    }

    const methods = own(routes, url.pathname)

    if (!methods) {
      return null
    }

    const method =
      policy.head === 'implicit' ? routeMethod(request.method, () => Object.hasOwn(methods, 'HEAD')) : request.method
    const handler = own(methods, method) ?? own(methods, 'ALL')

    if (!handler) {
      return policy.methodMismatch === 'not-found'
        ? null
        : new Response(null, { status: 405, headers: { Allow: Object.keys(methods).join(', ') } })
    }

    // Quotas use the effective method. Handlers still receive the original request and unread body.
    const limited = await policy.beforeHandler?.(request, env, url, method)

    if (limited) {
      return limited
    }

    try {
      return await handler(request, env, url)
    } catch (error) {
      if (!policy.onHandlerError) {
        throw error
      }

      return policy.onHandlerError(error, url)
    }
  }
}
