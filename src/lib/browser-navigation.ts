/**
 * Resolve a destination once, before handing it to Astro, the browser or a client-side router.
 * Reject other origins and embedded credentials even when the host is unchanged.
 */
export function localDestination(target: string | URL, base = window.location.href): URL {
  const url = new URL(target, base)

  if (
    url.origin !== window.location.origin ||
    url.username ||
    url.password ||
    !['https:', 'http:'].includes(url.protocol)
  ) {
    throw new Error('Navigation requires a same-origin URL')
  }

  return url
}

/** Preserve state on replacement unless the caller deliberately supplies new state. */
export function writeHistory(target: string | URL, mode: 'push' | 'replace', state?: unknown) {
  const url = localDestination(target)
  const replace = mode === 'replace'
  const value = state === undefined ? (replace ? window.history.state : null) : state

  if (replace) {
    window.history.replaceState(value, '', url)
  } else {
    window.history.pushState(value, '', url)
  }
}
