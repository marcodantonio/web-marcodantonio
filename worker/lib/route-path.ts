/** Keep separators and encoded values intact unless the router accepts repeated slashes. */
export function routeSegments(pathname: string, separators: 'preserve' | 'collapse' = 'preserve') {
  const segments = (pathname.startsWith('/') ? pathname.slice(1) : pathname).split('/')

  return separators === 'collapse' ? segments.filter(Boolean) : segments
}

/** Routers supporting implicit HEAD consult explicit registrations before dispatching to GET. */
export function routeMethod(requested: string, hasExplicitHead: () => boolean) {
  return requested === 'HEAD' && !hasExplicitHead() ? 'GET' : requested
}

/** Compare raw segments before decoding, keeping escaped slashes inside their own parameters. */
export function matches(
  pattern: readonly string[],
  path: readonly string[],
  scope: 'inclusive' | 'descendants' = 'inclusive'
) {
  const wildcard = pattern.at(-1) === '*'
  const required = wildcard ? pattern.length - 1 : pattern.length

  // A slash-delimited subtree includes "/api/" and excludes the bare mount "/api".
  if (wildcard && scope === 'descendants' && path.length === required) {
    return false
  }

  if (wildcard ? path.length < required : path.length !== required) {
    return false
  }

  for (let index = 0; index < required; index++) {
    const segment = pattern[index]
    const value = path[index]

    if (segment?.startsWith(':') || segment === '*') {
      if (!value) {
        return false
      }
    } else if (segment !== value) {
      return false
    }
  }

  return true
}

/** The API mount is optional for sites that delegate bare /api to the page renderer. */
export function isApiPath(pathname: string, scope: 'inclusive' | 'descendants' = 'inclusive') {
  return matches(['api', '*'], routeSegments(pathname), scope)
}

/** Decode the named parameters of a matching path. Invalid encodings raise a URIError. */
export function captures(pattern: readonly string[], path: readonly string[]) {
  const params = new Map<string, string>()

  for (const [index, segment] of pattern.entries()) {
    const value = path[index]

    if (segment.startsWith(':') && value !== undefined) {
      params.set(segment.slice(1), decodeURIComponent(value))
    }
  }

  return params
}

/** A malformed escape invalidates the entire match. Each router owns its public 400 response. */
export function routeParams(pattern: readonly string[], path: readonly string[]) {
  try {
    return captures(pattern, path)
  } catch (error) {
    if (error instanceof URIError) {
      return null
    }

    throw error
  }
}
