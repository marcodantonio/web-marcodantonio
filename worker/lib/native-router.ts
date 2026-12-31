import { RequestContext, type RouterEnv, type WorkerExecutionContext } from './native-context'
import { dispatchApi, type Next } from './response-scope'
import { RouterAdapter } from './native-router-core.ts'
import { normalizeRouteInput } from './route-selection'
import type { AppEnv } from './types/context'

export type { Next } from './response-scope'
export {
  RequestContext,
  type ContentfulStatusCode,
  type ContentlessStatusCode,
  type RedirectStatusCode,
  type StatusCode,
  type WorkerExecutionContext,
} from './native-context'
export { NativeRequest } from './native-request'

type HandlerResult = Response | void | Promise<Response | void>
export type Handler<E extends RouterEnv = AppEnv, Path extends string = string> = (
  context: RequestContext<E, Path>,
  next: Next
) => HandlerResult
export type MiddlewareHandler<E extends RouterEnv = AppEnv, Path extends string = string> = Handler<E, Path>
export type RouteHandler<E extends RouterEnv = AppEnv, Path extends string = string> = (
  context: RequestContext<E, Path>,
  next: Next
) => Response | Promise<Response | void>
type RouteHandlers<E extends RouterEnv, Path extends string> = [...MiddlewareHandler<E, Path>[], RouteHandler<E, Path>]
type ErrorHandler<E extends RouterEnv> = (error: Error, context: RequestContext<E>) => Response | Promise<Response>
type NotFoundHandler<E extends RouterEnv> = (context: RequestContext<E>) => Response | Promise<Response>

type Route<E extends RouterEnv> = {
  handler: Handler<E>
  middleware: boolean
  onError: ErrorHandler<E> | undefined
}

/** Ordered guards precede each route's handler chain. */
export class NativeRouter<E extends RouterEnv = AppEnv> {
  private readonly registry = new RouterAdapter<Route<E>>()
  readonly routes = this.registry.entries
  private readonly resolve = this.registry.resolver()
  private errorHandler: ErrorHandler<E> | undefined
  private missing: NotFoundHandler<E> = (c) => c.text('404 Not Found', 404)

  onError(handler: ErrorHandler<E>) {
    this.errorHandler = handler

    return this
  }

  notFound(handler: NotFoundHandler<E>) {
    this.missing = handler

    return this
  }

  use(handler: MiddlewareHandler<E>, ...handlers: MiddlewareHandler<E>[]): this
  use<Path extends string>(pattern: Path, ...handlers: MiddlewareHandler<E, NoInfer<Path>>[]): this
  use(pattern: string | MiddlewareHandler<E>, ...handlers: MiddlewareHandler<E>[]) {
    if (typeof pattern === 'function') {
      return this.register('ALL', '*', [pattern, ...handlers], true)
    }

    return this.register('ALL', pattern, handlers, true)
  }

  get<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('GET', path, handlers)
  }

  head<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('HEAD', path, handlers)
  }

  post<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('POST', path, handlers)
  }

  put<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('PUT', path, handlers)
  }

  patch<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('PATCH', path, handlers)
  }

  delete<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('DELETE', path, handlers)
  }

  options<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('OPTIONS', path, handlers)
  }

  all<Path extends string>(path: Path, ...handlers: RouteHandlers<E, NoInfer<Path>>) {
    return this.register('ALL', path, handlers)
  }

  on<Path extends string>(
    methods: string | string[],
    paths: Path | Path[],
    ...handlers: RouteHandlers<E, NoInfer<Path>>
  ) {
    for (const method of typeof methods === 'string' ? [methods] : methods) {
      for (const path of typeof paths === 'string' ? [paths] : paths) {
        this.register(method, path, handlers)
      }
    }

    return this
  }

  private register<Path extends string>(
    method: string,
    pattern: Path,
    handlers: Handler<E, Path>[],
    middleware = false
  ) {
    this.registry.chain(
      method,
      pattern,
      handlers.map((handler) => ({ middleware, handler: handler as Handler<E>, onError: undefined }))
    )

    return this
  }

  route(prefix: string, child: NativeRouter<E>) {
    if (child === this) {
      throw new Error('A router cannot mount itself')
    }

    const groups = new Map<string[], typeof child.routes>()
    for (const entry of child.routes) {
      const group = groups.get(entry.segments)
      if (group) group.push(entry)
      else groups.set(entry.segments, [entry])
    }
    for (const group of groups.values()) {
      const first = group[0]!
      this.registry.chain(
        first.method,
        first.path,
        group.map((row) => ({
          middleware: row.middleware,
          handler: row.handler,
          onError: row.onError ?? child.errorHandler,
        })),
        prefix
      )
    }

    return this
  }

  private async dispatch(context: RequestContext<E>) {
    const selection = this.resolve(context.req)
    context.req.routeFailure = selection.failure?.status
    return dispatchApi<Route<E>>(
      selection,
      context,
      (route, next) => route.handler(context, next),
      () => this.missing(context),
      (error, route) => {
        const handle = route?.onError ?? this.errorHandler
        return handle ? handle(error, context) : context.text('Internal Server Error', 500)
      }
    )
  }

  private readonly handleRequest = async (
    request: Request,
    env?: E['Bindings'],
    executionCtx?: WorkerExecutionContext
  ): Promise<Response> => {
    const context = new RequestContext<E>(request, env ?? ({} as E['Bindings']), executionCtx)

    return this.dispatch(context)
  }

  fetch = this.handleRequest

  request = (
    input: Request | string | URL,
    init?: RequestInit,
    env?: E['Bindings'],
    executionCtx?: WorkerExecutionContext
  ) => {
    const normalized = normalizeRouteInput(input)
    const request = normalized instanceof Request && !init ? normalized : new Request(normalized, init)

    return this.handleRequest(request, env, executionCtx)
  }
}

export default NativeRouter
