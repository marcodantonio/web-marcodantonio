import type { WorkerExecutionContext } from './execution-context'
import { ResponseScope, type ResponseOptions } from './response-scope'
import { NativeRequest } from './native-request'
import type { AppEnv } from './types/context'

export type RouterEnv = { Bindings: object; Variables: object }

export type { WorkerExecutionContext }

export type RedirectStatusCode = 300 | 301 | 302 | 303 | 304 | 305 | 306 | 307 | 308
type ClientErrorStatus =
  | 400
  | 401
  | 402
  | 403
  | 404
  | 405
  | 406
  | 407
  | 408
  | 409
  | 410
  | 411
  | 412
  | 413
  | 414
  | 415
  | 416
  | 417
  | 418
  | 421
  | 422
  | 423
  | 424
  | 425
  | 426
  | 428
  | 429
  | 431
  | 451
type ServerErrorStatus = 500 | 501 | 502 | 503 | 504 | 505 | 506 | 507 | 508 | 510 | 511
type SuccessStatus = 200 | 201 | 202 | 203 | 204 | 205 | 206 | 207 | 208 | 226
// The Fetch response helpers produce final responses, never informational responses or upgrades.
export type StatusCode = SuccessStatus | RedirectStatusCode | ClientErrorStatus | ServerErrorStatus
export type ContentlessStatusCode = 204 | 205 | 304
export type ContentfulStatusCode = Exclude<StatusCode, ContentlessStatusCode>

/** Per-request bindings, typed middleware state and a mutable Fetch response. */
export class RequestContext<E extends RouterEnv = AppEnv, Path extends string = string> extends ResponseScope<
  E['Bindings'],
  NativeRequest<Path>,
  E['Variables'],
  ContentfulStatusCode,
  RedirectStatusCode
> {
  error?: Error
  constructor(request: Request, env: E['Bindings'], execution?: WorkerExecutionContext) {
    super(new NativeRequest<Path>(request), env, execution)
  }

  status = (status: StatusCode) => {
    this.statusCode = status
  }

  body = (
    ...[body, options, headers]:
      | [body: null, options?: ResponseOptions<StatusCode>, headers?: HeadersInit]
      | [body: BodyInit | null, options?: ResponseOptions<ContentfulStatusCode>, headers?: HeadersInit]
  ) => {
    return this.respond(body, options, headers)
  }

  html = (value: string, options?: ResponseOptions<ContentfulStatusCode>, headers?: HeadersInit) => {
    return this.respond(value, options, headers, 'text/html; charset=UTF-8')
  }
}
