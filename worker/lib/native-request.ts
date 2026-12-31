import { RequestView } from './request-view'
import { routingPath } from './route-selection'

export { routingPath }

type ParamNames<Path extends string> = Path extends `${infer Segment}/${infer Rest}`
  ? ParamNames<Segment> | ParamNames<Rest>
  : Path extends `:${infer Name}`
    ? Name
    : never

/** Fetch request with the parameters of the currently executing route or middleware. */
export class NativeRequest<Path extends string = string> extends RequestView {
  routeFailure: 404 | 405 | undefined

  param<Pattern extends string = Path>(name: ParamNames<Pattern>): string
  param(name: string): string | undefined
  param<Pattern extends string = Path>(): Record<ParamNames<Pattern>, string> & Record<string, string>
  param(name?: string) {
    return name === undefined ? Object.fromEntries(this.parameters) : this.parameters.get(name)
  }
}
