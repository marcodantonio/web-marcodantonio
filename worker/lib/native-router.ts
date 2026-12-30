import { finalizeResponse } from './http-adapters.ts'
import { methodNotAllowed } from './http-response.ts'
import { dispatchRoutes } from './native-router-core.ts'
import { routePolicy, routeSource } from './route-policy.ts'
import { registerTable } from './route-registration.ts'
import { resolveRoute, routeAllow, routingPath, type RoutePolicy } from './route-selection.ts'

type Result<T> = T | Promise<T>
export type Handler<Bindings = Env> = (request: Request, env: Bindings, url: URL) => Result<Response>

type RoutingPolicy<Bindings> = RoutePolicy & {
  beforeMatch?: (request: Request, env: Bindings, url: URL) => Result<Response | null | undefined>
  beforeHandler?: (request: Request, env: Bindings, url: URL, method: string) => Result<Response | undefined>
  onHandlerError?: (error: unknown, url: URL) => Response
}

/** Dispatch exact Fetch routes. A miss returns null so the site can serve a page or its own 404. */
export function createRouter<Bindings>(
  table: Record<string, Record<string, Handler<Bindings>>>,
  policy: RoutingPolicy<Bindings> = routePolicy
) {
  const routes = registerTable(table)

  return async function dispatch(request: Request, env: Bindings): Promise<Response | null> {
    const url = new URL(request.url)
    url.pathname = routingPath(url.pathname)
    const early = await policy.beforeMatch?.(request, env, url)

    // A site may explicitly delegate a page (null). Only undefined continues to the table.
    if (early !== undefined) {
      return early && finalizeResponse(request, early)
    }

    const { chain, endpoint, method, failure } = resolveRoute<Handler<Bindings>>(
      request,
      { ...routeSource, routes },
      policy,
      url
    )

    // Guards inspect the original request and use the selected method for quotas.
    if (endpoint) {
      const limited = await policy.beforeHandler?.(request, env, url, method)

      if (limited) {
        return finalizeResponse(request, limited)
      }
    }

    const methods = routes[url.pathname]
    // Handlers branching on the verb must never take a write branch on an implicit HEAD.
    const input =
      request.method === 'HEAD' && method === 'GET' && methods && Object.hasOwn(methods, 'GET')
        ? new Request(request, { method })
        : request
    const response = await dispatchRoutes(
      chain,
      ({ route }) => route(input, env, url),
      () => (failure?.status === 405 ? methodNotAllowed(failure.allow) : null),
      (error, match) => {
        if (!match || !policy.onHandlerError) {
          throw error
        }

        return policy.onHandlerError(error, url)
      }
    )

    if (!response) {
      return null
    }

    // ALL handlers can reject the verb after checking origin and credentials.
    if (response.status === 405 && methods && !response.headers.has('Allow')) {
      const headers = new Headers(response.headers)
      headers.set('Allow', routeAllow(Object.keys(methods), policy))

      return finalizeResponse(request, response, headers)
    }

    return finalizeResponse(request, response)
  }
}
