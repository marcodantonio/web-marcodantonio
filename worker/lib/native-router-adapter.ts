import { RouterAdapter } from './native-router-core.ts'
import { routePolicy } from './route-policy.ts'
import { RequestScope, RequestView } from './request-view.ts'
import type { RoutePolicy } from './route-selection.ts'

type Result<T> = T | Promise<T>
export type Handler<E = Env> = (
  request: Request,
  env: E,
  url: URL,
  params: ReadonlyMap<string, string>
) => Result<Response>
class Context<E> extends RequestScope<E, RequestView> {
  readonly url: URL
  readonly method: string
  readonly matched: boolean

  constructor(req: RequestView, env: E, url: URL, method: string, matched: boolean) {
    super(req, env)
    this.url = url
    this.method = method
    this.matched = matched
  }

  get params() {
    return this.req.parameters
  }
}
export type MiddlewareHandler<E = Env> = (
  context: Context<E>,
  next: () => Promise<Response | null>
) => Result<Response | null>
type Entry<E> = { middleware: true; handler: MiddlewareHandler<E> } | { middleware: false; handler: Handler<E> }
type Options = RoutePolicy & { onHandlerError?: ((error: unknown, url: URL) => Response) | undefined }

/** Fetch boundary. Registration, matching and continuation are independent of site bindings. */
export class NativeRouter<E = Env> {
  private readonly registry = new RouterAdapter<Entry<E>>()

  use(path: string, handler: MiddlewareHandler<E>) {
    this.registry.add('ALL', path, { middleware: true, handler })
    return this
  }

  on(method: string, path: string, handler: Handler<E>) {
    this.registry.add(method, path, { middleware: false, handler })
    return this
  }

  get(path: string, handler: Handler<E>) {
    return this.on('GET', path, handler)
  }
  post(path: string, handler: Handler<E>) {
    return this.on('POST', path, handler)
  }
  patch(path: string, handler: Handler<E>) {
    return this.on('PATCH', path, handler)
  }
  put(path: string, handler: Handler<E>) {
    return this.on('PUT', path, handler)
  }
  delete(path: string, handler: Handler<E>) {
    return this.on('DELETE', path, handler)
  }
  head(path: string, handler: Handler<E>) {
    return this.on('HEAD', path, handler)
  }
  options(path: string, handler: Handler<E>) {
    return this.on('OPTIONS', path, handler)
  }
  all(path: string, handler: Handler<E>) {
    return this.on('ALL', path, handler)
  }
  handler(policy: Options = routePolicy) {
    const resolve = this.registry.resolver(policy)
    return async (request: Request, env: E): Promise<Response | null> => {
      const req = new RequestView(request)
      const url = req.routingUrl()
      const { dispatch, endpoint, method, methodFailure, completeMethodResponse } = resolve(req)
      const context: Context<E> = new Context(req, env, url, method, !!endpoint)
      const result = await dispatch<Response | null>(
        ({ route }, next, params) => {
          if (route.middleware) {
            return route.handler(context, next)
          }
          return route.handler(req.raw, env, url, params)
        },
        methodFailure,
        (invalid) => invalid,
        (error, match) => {
          if (!match || match.route.middleware || !policy.onHandlerError) throw error
          return policy.onHandlerError(error, url)
        }
      )
      return result && completeMethodResponse(result)
    }
  }
}

export default NativeRouter
