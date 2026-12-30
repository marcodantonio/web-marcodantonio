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
  allowed?: readonly string[] | undefined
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

/** Choose the verb only within the winning path. ALL is a fallback, never an advertised method. */
function selectMethod(methods: readonly string[], requested: string, head: RoutePolicy['head']) {
  const method = head === 'explicit' ? requested : routeMethod(requested, () => methods.includes('HEAD'))
  const target = methods.includes(method) ? method : 'ALL'

  return { method, target }
}

function specificity(segment: string | undefined) {
  if (segment === '*') {
    return 0
  }

  return segment?.startsWith(':') ? 1 : 2
}

/** Compare left to right. A completed path wins over a trailing wildcard matching zero segments. */
function comparePaths(left: readonly string[], right: readonly string[]) {
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = specificity(left[index]) - specificity(right[index])

    if (difference) {
      return difference
    }
  }

  return 0
}

function matchingEndpoints(routes: readonly Registration[], path: readonly string[], excludeHead = false) {
  const endpoints = new Set<Registration>()
  const methods: string[] = []
  let best: readonly string[] | undefined

  for (const route of routes) {
    if (
      route.middleware ||
      !route.method ||
      (excludeHead && route.method === 'HEAD') ||
      !matches(route.segments, path)
    ) {
      continue
    }

    const order = best ? comparePaths(route.segments, best) : 1

    if (order < 0) {
      continue
    }

    if (order > 0) {
      best = route.segments
      endpoints.clear()
      methods.length = 0
    }

    endpoints.add(route)
    methods.push(route.method)
  }

  // A page renderer does not declare every unknown API path as GET-only.
  const page = best?.length === 1 && best[0] === '*' && methods.every((verb) => verb === 'GET')

  return { endpoints, methods, page }
}

/** Keep matching guards in place and select the most specific endpoint before negotiating the verb. */
export function routeSelector(
  routes: readonly Registration[],
  requested: string,
  path: readonly string[],
  head: RoutePolicy['head']
) {
  const { endpoints, methods, page } = matchingEndpoints(routes, path)

  // An explicit HEAD can specialize a GET pattern without reserving its representation.
  // Reconsider only GET at the next winning path, never a broader write or ALL handler.
  if (methods.length && methods.every((verb): boolean => verb === 'HEAD')) {
    const base = matchingEndpoints(routes, path, true)

    if (!base.page && base.methods.includes('GET')) {
      methods.unshift('GET')

      for (const route of base.endpoints) {
        if (route.method === 'GET') {
          endpoints.add(route)
        }
      }
    }
  }

  const { method, target } = selectMethod(methods, requested, head)

  function accepts(route: Registration) {
    if (!route.middleware && route.method) {
      return route.method === target && endpoints.has(route)
    }

    return (!route.method || route.method === 'ALL' || route.method === method) && matches(route.segments, path)
  }

  accepts.method = method
  accepts.allowed = methods.length && !page ? methods : undefined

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
    const verbs = methods && Object.keys(methods)
    const { method, target } = selectMethod(verbs ?? [], request.method, policy.head)
    const route = methods && own(methods, target)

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
      allowed: verbs,
      failure: endpoint ? null : miss(policy, verbs),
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

    const match = { route, params: routeParams(route.segments, raw) }
    chain.push(match)

    if (!route.middleware && route.method) {
      endpoint ??= match

      if (source.kind === 'first') {
        break
      }
    }
  }

  return {
    url,
    pathname,
    method: accepts.method,
    chain,
    endpoint,
    allowed: accepts.allowed,
    failure: endpoint ? null : miss(policy, accepts.allowed),
  }
}
