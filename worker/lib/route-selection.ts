import { matches, routeMethod, routeParams, routeSegments } from './route-path.ts'

export type RoutePolicy = {
  head: 'implicit' | 'explicit'
  methodMismatch: 'not-found' | 'method-not-allowed'
}

type Registration = { method?: string; segments: readonly string[]; middleware?: boolean }

export type RouteSource<T> =
  | { kind: 'exact'; routes: Record<string, Record<string, T>> }
  | {
      kind: 'first' | 'ordered'
      routes: readonly (T & Registration)[]
      separators: 'preserve' | 'collapse'
      literals: 'decoded' | 'raw'
    }

type Match<T> = { route: T; params: Map<string, string> | null }
type Failure = { status: 404 } | { status: 405; allow: string }

export type RouteResolution<T> = {
  url: URL
  pathname: string
  method: string
  chain: Match<T>[]
  endpoint: Match<T> | undefined
  failure: Failure | null
}

/** Preserve Fetch inputs and the two local request conventions used by the router classes. */
export function normalizeRouteInput(input: Request | URL | string, relative: 'rooted' | 'local') {
  if (input instanceof Request) {
    return input
  }

  if (relative === 'rooted') {
    return typeof input === 'string' && input.startsWith('/') ? new URL('http://localhost' + input).href : input
  }

  const value = String(input)

  if (/^https?:\/\//iu.test(value)) {
    return value
  }

  return 'http://localhost' + (value.startsWith('/') ? value : '/' + value)
}

/** Decode literal segments for guards without turning escaped delimiters into new path boundaries. */
export function routingPath(pathname: string) {
  if (!pathname.includes('%')) {
    return pathname
  }

  return pathname
    .split('/')
    .map((segment) => {
      try {
        // Protect percent, backslash and controls before URL serialization.
        return decodeURI(segment.replace(/%(25|5c|[01][\da-f]|7f)/giu, '%25$1'))
      } catch {
        // A malformed capture must still pass through guards on other segments.
        return segment
      }
    })
    .join('/')
}

function effectiveMethod(requested: string, head: RoutePolicy['head'], hasHead: () => boolean) {
  return head === 'explicit' ? requested : routeMethod(requested, hasHead)
}

/** The predicate also exposes the selected method for quotas and dispatch. */
export function routeSelector(
  routes: readonly Registration[],
  requested: string,
  path: readonly string[],
  head: RoutePolicy['head']
) {
  const method = effectiveMethod(requested, head, () =>
    routes.some((route) => route.method === 'HEAD' && matches(route.segments, path))
  )

  function accepts(route: Registration) {
    return (
      (route.method === undefined || route.method === 'ALL' || route.method === method) && matches(route.segments, path)
    )
  }

  accepts.method = method

  return accepts
}

function own<T>(table: Record<string, T>, key: string) {
  return Object.hasOwn(table, key) ? table[key] : undefined
}

/** Advertise concrete methods once, including HEAD when GET covers it. */
export function routeAllow(methods: readonly string[], policy: RoutePolicy) {
  const allowed = new Set<string>()

  for (const method of methods) {
    if (method === 'ALL') {
      continue
    }

    allowed.add(method)

    if (method === 'GET' && policy.head === 'implicit') {
      allowed.add('HEAD')
    }
  }

  return [...allowed].join(', ')
}

function pageFallback(route: Registration) {
  return !route.middleware && route.method === 'GET' && route.segments.length === 1 && route.segments[0] === '*'
}

function miss(policy: RoutePolicy, allowed: string[] | undefined): Failure {
  if (allowed && policy.methodMismatch === 'method-not-allowed') {
    return { status: 405, allow: routeAllow(allowed, policy) }
  }

  return { status: 404 }
}

/** Resolve the original Fetch request or the URL already inspected by a pre-match guard. */
export function resolveRoute<T>(
  request: Pick<Request, 'method' | 'url'>,
  source: RouteSource<T>,
  policy: RoutePolicy,
  url = new URL(request.url)
): RouteResolution<T> {
  const chain: Match<T>[] = []
  let endpoint: Match<T> | undefined

  if (source.kind === 'exact') {
    url.pathname = routingPath(url.pathname)
    const methods = own(source.routes, url.pathname)
    const method = effectiveMethod(
      request.method,
      policy.head,
      () => methods !== undefined && Object.hasOwn(methods, 'HEAD')
    )
    const route = methods && (own(methods, method) ?? own(methods, 'ALL'))

    if (route !== undefined) {
      endpoint = { route, params: new Map() }
      chain.push(endpoint)
    }

    return {
      url,
      pathname: url.pathname,
      method,
      chain,
      endpoint,
      failure: endpoint ? null : miss(policy, methods && Object.keys(methods)),
    }
  }

  const pathname = source.literals === 'decoded' ? routingPath(url.pathname) : url.pathname
  const path = routeSegments(pathname, source.separators)
  const raw = pathname === url.pathname ? path : routeSegments(url.pathname, source.separators)
  const accepts = routeSelector(source.routes, request.method, path, policy.head)

  for (const route of source.routes) {
    if (!accepts(route)) {
      continue
    }

    // A catch-all page renderer must not swallow a method mismatch on a concrete API path.
    if (
      !endpoint &&
      pageFallback(route) &&
      source.routes.some((item) => !item.middleware && !pageFallback(item) && matches(item.segments, path))
    ) {
      continue
    }

    const match = { route, params: routeParams(route.segments, raw) }
    chain.push(match)

    if (!route.middleware) {
      endpoint ??= match

      if (source.kind === 'first') {
        break
      }
    }
  }

  let allowed: string[] | undefined

  if (!endpoint && policy.methodMismatch === 'method-not-allowed') {
    const methods = new Set<string>()

    for (const route of source.routes) {
      if (!route.middleware && !pageFallback(route) && route.method && matches(route.segments, path)) {
        methods.add(route.method)
      }
    }

    if (methods.size) {
      allowed = [...methods]
    }
  }

  return {
    url,
    pathname,
    method: accepts.method,
    chain,
    endpoint,
    failure: endpoint ? null : miss(policy, allowed),
  }
}
