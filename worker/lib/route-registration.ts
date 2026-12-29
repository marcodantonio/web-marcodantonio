import { routeSegments } from './route-path.ts'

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

  return { method: method.toUpperCase(), path, segments: routeSegments(path), middleware }
}

/** Keep exact tables indexed by literal path, with no inherited handlers or silent collisions. */
export function registerTable<T>(routes: Record<string, Record<string, T>>) {
  const table: Record<string, Record<string, T>> = Object.create(null)

  for (const [pattern, handlers] of Object.entries(routes)) {
    for (const [verb, handler] of Object.entries(handlers)) {
      const { path, method } = registerRoute(verb, pattern)
      const methods: Record<string, T> = (table[path] ??= Object.create(null))

      if (Object.hasOwn(methods, method)) {
        throw new Error('Duplicate route: ' + method + ' ' + path)
      }

      methods[method] = handler
    }
  }

  return table
}
