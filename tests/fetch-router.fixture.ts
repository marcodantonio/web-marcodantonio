import { NativeRouter, type Handler } from '../worker/lib/native-router.ts'
import { routePolicy } from '../worker/lib/route-policy.ts'
import type { RoutePolicy } from '../worker/lib/route-selection.ts'

export type { Handler }
type Result<T> = T | Promise<T>
type Scenario<E> = RoutePolicy & {
  beforeMatch?: (request: Request, env: E, url: URL) => Result<Response | null | undefined>
  beforeHandler?: (request: Request, env: E, url: URL, method: string) => Result<Response | undefined>
  onHandlerError?: (error: unknown, url: URL) => Response
}

/** Expand parameterized test vectors through the same public methods as production. */
export function createRouter<E>(
  vectors: Record<string, Record<string, Handler<E>>>,
  policy: Scenario<E> = routePolicy
) {
  const app = new NativeRouter<E>()
  app.use('*', async ({ req, env, url, matched, method }, next) => {
    const early = await policy.beforeMatch?.(req.raw, env, url)
    if (early !== undefined) return early
    const blocked = matched ? await policy.beforeHandler?.(req.raw, env, url, method) : undefined
    return blocked ?? next()
  })
  for (const [path, methods] of Object.entries(vectors)) {
    for (const [method, handler] of Object.entries(methods)) app.on(method, path, handler)
  }
  return app.handler(policy)
}
