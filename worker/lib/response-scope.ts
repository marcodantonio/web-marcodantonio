import type { RouterAdapter } from './native-router-core.ts'
import { mergeResponseHeaders, redirectLocation, responseText, updateResponseHeader } from './http-adapters.ts'
import type { WorkerExecutionContext } from './execution-context.ts'
import { RequestScope, type RequestView } from './request-view.ts'

export type ResponseOptions<Status extends number> = Status | { status?: Status; headers?: HeadersInit }

/** Response state for Worker handlers that can compose headers before and after the endpoint. */
export class ResponseScope<
  Bindings,
  View extends RequestView,
  Variables extends object = { requestId?: string },
  ContentStatus extends number = number,
  RedirectStatus extends number = number,
> extends RequestScope<Bindings, View, Variables> {
  finalized = false
  private current: Response | undefined
  protected statusCode = 200

  constructor(
    req: View,
    env: Bindings,
    private readonly execution?: WorkerExecutionContext
  ) {
    super(req, env)
  }

  get executionCtx() {
    if (!this.execution) {
      throw new Error('No Worker execution context is available')
    }

    return this.execution
  }

  get res() {
    this.current ??= new Response(null)

    return this.current
  }

  set res(response: Response) {
    if (response.status === 101) {
      this.current = response
    } else if (response !== this.current) {
      // Upstream responses and redirects can have immutable headers. Keep streams intact.
      const mutable = new Response(response.body, response)

      if (this.current) {
        mergeResponseHeaders(mutable.headers, this.current.headers, this.finalized ? 'inherit' : 'overlay')
      }

      this.current = mutable
    }

    this.finalized = true
  }

  header = (name: string, value: string | undefined, options?: { append?: boolean }) => {
    updateResponseHeader(this.res.headers, name, value, options?.append)
  }

  /** A middleware may return void only after the nested handler produced a response. */
  commit = (response: Response | void) => {
    if (response instanceof Response) this.res = response
    if (!this.finalized) throw new Error('Handler did not return a response or await next()')
    return this.res
  }

  hasHeader(name: string) {
    return this.current?.headers.has(name) ?? false
  }

  json = <T>(value: T, options?: ResponseOptions<ContentStatus>, headers?: HeadersInit) => {
    const json = JSON.stringify(value)
    if (json === undefined) throw new TypeError('Expected a JSON value')
    return this.respond(json, options, headers, 'application/json')
  }

  text = (value: string, options?: ResponseOptions<ContentStatus>, headers?: HeadersInit) =>
    this.respond(value, options, headers, 'text/plain; charset=UTF-8')

  redirect = (location: string | URL, status?: RedirectStatus) =>
    this.respond(null, status ?? 302, { Location: redirectLocation(location) })

  protected respond(
    body: BodyInit | null,
    options?: ResponseOptions<number>,
    headers?: HeadersInit,
    contentType?: string
  ) {
    const status = typeof options === 'number' ? options : (options?.status ?? this.statusCode)
    const result = new Headers(this.current?.headers)

    if (this.finalized) {
      result.delete('Content-Length')
      result.delete('Content-Type')
    }

    if (contentType) {
      result.set('Content-Type', contentType)
    }

    if (typeof options === 'object' && options.headers) {
      mergeResponseHeaders(result, new Headers(options.headers))
    }

    if (headers) {
      mergeResponseHeaders(result, new Headers(headers))
    }

    this.current = new Response(typeof body === 'string' ? responseText(body, status) : body, {
      status,
      headers: result,
    })

    return this.current
  }
}

export type Next = () => Promise<Response>

type Resolution<Route extends { middleware: boolean }> = ReturnType<ReturnType<RouterAdapter<Route>['resolver']>>

/** Resolve API misses after guards and expose the committed response to each parent middleware. */
export async function dispatchApi<Route extends { middleware: boolean }>(
  selection: Resolution<Route>,
  context: {
    readonly finalized: boolean
    readonly res: Response
    commit: (response: Response | void) => Response
    error?: unknown
  },
  invoke: (route: Route, next: Next) => Response | void | Promise<Response | void>,
  missing: () => Response | Promise<Response>,
  onError: (error: Error, route: Route | undefined) => Response | Promise<Response>
) {
  const response = await selection.dispatch<Response>(
    async ({ route }, next) => context.commit(await invoke(route, next)),
    async () => {
      if (context.finalized) return context.res
      return context.commit(selection.methodFailure() ?? (await missing()))
    },
    context.commit,
    async (cause, match) => {
      const error = cause instanceof Error ? cause : new Error('Request failed', { cause })
      context.error = error
      return context.commit(await onError(error, match?.route))
    }
  )
  return selection.completeMethodResponse(response)
}
