import type { RequestView } from './request-view.ts'
import { RouteRegistry } from './route-registration.ts'
import { routePolicy, routeSource } from './route-policy.ts'
import { finalizeResponse } from './http-adapters.ts'
import { methodNotAllowed, failure as errorResponse } from './http-response.ts'
import { resolveRoute, routeAllow, type RoutePolicy, type RouteSource } from './route-selection.ts'

export class RouterAdapter<T extends { middleware: boolean }> extends RouteRegistry<T> {
  resolver(policy: RoutePolicy = routePolicy) {
    const resolve = applicationRoutes(this.entries, policy)
    return (view: Pick<RequestView, 'routePath' | 'withParams' | 'raw'>) => {
      const selected = resolve(view.raw)
      view.routePath = selected.matchedRoute?.path ?? ''
      type Match = (typeof selected.chain)[number]
      function dispatch<Output>(
        invoke: (match: Match, next: () => Promise<Output>, params: ReadonlyMap<string, string>) => Result<Output>,
        finish: () => Result<Output>,
        invalid: (response: Response) => Result<Output>,
        onError?: (error: unknown, match: Match | undefined) => Result<Output>
      ) {
        return selected.dispatch<Output>(
          (match, next) => {
            const params = match.params
            if (params === null) return invalid(invalidPathResponse())
            return view.withParams<Output>(params, async () => {
              // Negotiation applies only to the selected endpoint. Guards and finalization see the original HEAD.
              const original = view.raw
              if (
                original.method !== 'HEAD' ||
                match.route.middleware ||
                match.route.method !== 'GET' ||
                selected.method !== 'GET'
              ) {
                return invoke(match, next, params)
              }
              view.raw = new Request(original, { method: 'GET' })
              try {
                return await invoke(match, next, params)
              } finally {
                view.raw = original
              }
            })
          },
          finish,
          onError
            ? (error, match) => {
                // Unwinding restores the method and parent captures. Rebind only the failed route for the boundary.
                const params = match?.params
                return params ? view.withParams<Output>(params, () => onError(error, match)) : onError(error, match)
              }
            : undefined
        )
      }
      return { ...selected, dispatch }
    }
  }
}

export function invalidPathResponse() {
  return errorResponse('invalid_path', 400)
}

/** All application adapters resolve the live registrations with the same path rules. */
export function applicationRoutes<T extends { method: string; segments: readonly string[]; middleware: boolean }>(
  routes: readonly T[],
  policy: RoutePolicy = routePolicy
) {
  const resolve = createRouteResolver<T>({ ...routeSource, routes }, policy)
  return (request: Request, url?: URL) => {
    const selection = resolve(request, url)
    type Match = (typeof selection.chain)[number]

    // Dispatch only the negotiated matches. Guards own their continuation, even on a method miss.
    function dispatch<Output>(
      invoke: (match: Match, next: () => Promise<Output>) => Result<Output>,
      finish: () => Result<Output>,
      onError?: (error: unknown, match: Match | undefined) => Result<Output>
    ) {
      return dispatchRoutes(selection.chain, invoke, finish, onError)
    }

    return { ...selection, dispatch }
  }
}

/** Bind policy once per router. Keep registrations live and defer 405 responses until guards have run. */
export function createRouteResolver<T>(source: RouteSource<T>, policy: RoutePolicy) {
  return (request: Request, url?: URL) => {
    const selection = resolveRoute(request, source, policy, url)
    const { failure } = selection

    return {
      ...selection,
      hasInvalidCapture: selection.chain.some(({ params }) => params === null),
      matchedRoute: selection.endpoint?.route ?? selection.chain.at(-1)?.route,
      completeMethodResponse(response: Response) {
        if (response.status !== 405 || response.headers.has('Allow') || !selection.endpoint || !selection.allowed) {
          return finalizeResponse(request, response)
        }

        const headers = new Headers(response.headers)
        headers.set('Allow', routeAllow(selection.allowed, policy))

        return finalizeResponse(request, response, headers)
      },
      methodFailure: () => (failure?.status === 405 ? methodNotAllowed(failure.allow) : null),
    }
  }
}

type Result<T> = T | Promise<T>

/** Run the selected handlers in order. Each frame owns its continuation and error boundary. */
export async function dispatchRoutes<Route, Output>(
  routes: readonly Route[],
  invoke: (route: Route, next: () => Promise<Output>) => Result<Output>,
  finish: () => Result<Output>,
  onError?: (error: unknown, route: Route | undefined) => Result<Output>
): Promise<Output> {
  async function run(index: number): Promise<Output> {
    const route = routes[index]

    try {
      if (route === undefined) {
        return await finish()
      }

      let called = false

      return await invoke(route, async () => {
        if (called) {
          throw new Error('next() called multiple times')
        }

        called = true

        return run(index + 1)
      })
    } catch (error) {
      if (!onError) {
        throw error
      }

      return onError(error, route)
    }
  }

  return run(0)
}
