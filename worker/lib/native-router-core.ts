import { finalizeResponse } from './http-adapters.ts'
import { methodNotAllowed } from './http-response.ts'
import { resolveRoute, routeAllow, type RoutePolicy, type RouteSource } from './route-selection.ts'

/** Bind policy once per router. Keep registrations live and defer 405 responses until guards have run. */
export function createRouteResolver<T>(source: RouteSource<T>, policy: RoutePolicy) {
  return (request: Request, url?: URL) => {
    const selection = resolveRoute(request, source, policy, url)
    const { failure } = selection

    return {
      ...selection,
      completeMethodResponse(response: Response) {
        if (response.status !== 405 || response.headers.has('Allow') || !selection.endpoint || !selection.allowed) {
          return response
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
