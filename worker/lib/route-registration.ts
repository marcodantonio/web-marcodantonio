import { routeSegments } from './route-path.ts'
import { routingPath } from './route-selection.ts'

function mount(prefix: string, pattern: string) {
  const base = prefix.startsWith('/') ? prefix : '/' + prefix

  if (pattern === '/') {
    return base
  }

  return (base.endsWith('/') ? base : base + '/') + (pattern.startsWith('/') ? pattern.slice(1) : pattern)
}

/** Compile once at registration. Never collapse separators or decode a pattern into extra segments. */
export function registerRoute(method: string, pattern: string, middleware = false, prefix = '/') {
  const path = mount(prefix, pattern)

  return { method: method.toUpperCase(), path, segments: routeSegments(routingPath(path)), middleware }
}

type Pattern = ReturnType<typeof registerRoute>

/** Maintain the same live list for direct, grouped and mounted registrations. */
export class RouteRegistry<T extends { middleware: boolean }> {
  readonly entries: (Pattern & T)[] = []

  private guards = 0
  private readonly patterns = new Set<string>()

  add(method: string, pattern: string, details: T, prefix = '/') {
    this.chain(method, pattern, [details], prefix)
  }

  /** A chain is one declaration. Two declarations must never compete for the same captures. */
  chain(method: string, pattern: string, handlers: readonly T[], prefix = '/') {
    const first = handlers[0]
    if (!first || handlers.some((item) => item.middleware !== first.middleware)) throw new Error('Invalid route chain')
    const route = registerRoute(method, pattern, first.middleware, prefix)
    const entries = handlers.map((details) => ({ ...details, ...route }))
    if (first.middleware) {
      this.entries.splice(this.guards, 0, ...entries)
      this.guards += entries.length
      return
    }
    const key = route.method + ' ' + route.segments.map((part) => (part.startsWith(':') ? ':' : part)).join('/')
    if (this.patterns.has(key)) throw new Error('Duplicate route: ' + route.method + ' ' + route.path)
    this.patterns.add(key)
    this.entries.push(...entries)
  }
}
