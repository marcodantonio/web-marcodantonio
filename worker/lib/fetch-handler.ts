import type { RequestContext } from './native-router'
import type { AppEnv } from './types/context'

/** Give a handler only the request, the bindings and its own copy of the matched URL. */
export function fetchHandler(
  handler: (request: Request, env: AppEnv['Bindings'], url: URL) => Response | Promise<Response>
) {
  return ({ env, req }: RequestContext) => handler(req.raw, env, req.routingUrl())
}
