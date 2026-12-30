import { requestQuery } from './request-query.ts'
import { routingPath } from './route-selection.ts'

/** One parsed URL per request. Replacing the request invalidates every cached path. */
export class RequestView {
  protected urlParts: URL
  private matchedPath: string | undefined
  routePath = ''

  private captures: ReadonlyMap<string, string> = new Map()

  get parameters() {
    return this.captures
  }

  /** A guard sees its own captures before and after awaiting the next handler. */
  async withParams<T>(params: ReadonlyMap<string, string>, run: () => T | Promise<T>): Promise<T> {
    const parent = this.captures
    this.captures = params
    try {
      return await run()
    } finally {
      this.captures = parent
    }
  }

  private bytes: Promise<ArrayBuffer> | undefined
  protected request: Request

  constructor(request: Request) {
    this.request = request
    this.urlParts = new URL(request.url)
  }

  get raw() {
    return this.request
  }

  set raw(request: Request) {
    this.request = request
    this.urlParts = new URL(request.url)
    this.matchedPath = undefined
    this.bytes = undefined
  }

  // Never clone or read the body during dispatch. Bounded readers and webhooks use raw directly.
  arrayBuffer() {
    this.bytes ??= this.request.arrayBuffer()

    return this.bytes
  }

  async text() {
    return new TextDecoder().decode(await this.arrayBuffer())
  }

  async json<T = unknown>(): Promise<T> {
    return JSON.parse(await this.text())
  }

  async formData() {
    return new Response(await this.arrayBuffer(), { headers: this.request.headers }).formData()
  }

  async blob() {
    return new Blob([await this.arrayBuffer()], { type: this.header('content-type') ?? '' })
  }

  get method() {
    return this.request.method
  }

  get url() {
    if (!this.routePath || this.path === this.rawPath) {
      return this.request.url
    }

    // URL-based guards must see the same literal prefixes as the router. Keep captures and query bytes intact.
    const pattern = this.routePath.split('/')
    const matched = this.path.split('/')
    const url = new URL(this.request.url)
    url.pathname = this.rawPath
      .split('/')
      .map((raw, index) => {
        const value = matched[index]

        return value && value === pattern[index] && /^[\w.~-]+$/u.test(value) ? value : raw
      })
      .join('/')

    return url.href
  }

  get rawPath() {
    return this.urlParts.pathname
  }

  get path() {
    this.matchedPath ??= routingPath(this.rawPath)

    return this.matchedPath
  }

  header(name: string): string | undefined
  header(): Record<string, string>
  header(name?: string) {
    if (name !== undefined) {
      return this.request.headers.get(name) ?? undefined
    }

    return Object.fromEntries(this.request.headers)
  }

  query(name: string): string | undefined
  query(): Record<string, string>
  query(name?: string) {
    return requestQuery(this.urlParts.searchParams, name)
  }

  queries(name: string): string[] | undefined
  queries(): Record<string, string[]>
  queries(name?: string) {
    const search = this.urlParts.searchParams

    if (name !== undefined) {
      return name && search.has(name) ? search.getAll(name) : undefined
    }

    const values: Record<string, string[]> = Object.create(null)

    for (const [key, value] of search) {
      if (key) {
        const entries = (values[key] ??= [])
        entries.push(value)
      }
    }

    return values
  }

  /** Return an independent URL for Fetch handlers that may mutate search parameters. */
  routingUrl() {
    const url = new URL(this.urlParts.href)
    url.pathname = this.path

    return url
  }
}

/** Isolate bindings and typed middleware values without allocating a store for stateless routes. */
export class RequestScope<Bindings, View extends RequestView, Variables extends object = { requestId?: string }> {
  private variables?: Map<keyof Variables | 'requestId', unknown>

  readonly req: View
  readonly env: Bindings

  constructor(req: View, env: Bindings) {
    this.req = req
    this.env = env
  }

  get requestId() {
    const id = this.variables?.get('requestId')
    return typeof id === 'string' && id.length > 0 ? id : undefined
  }

  get = <Key extends keyof Variables>(key: Key): Variables[Key] => {
    return this.variables?.get(key) as Variables[Key]
  }

  set = <Key extends keyof Variables>(key: Key, value: Variables[Key]) => {
    this.variables ??= new Map()
    this.variables.set(key, value)
  }
}
