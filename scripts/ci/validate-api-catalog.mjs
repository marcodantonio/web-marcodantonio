/** Lowercase HTTP operation keys used in route indexes and OpenAPI path items. */
export const apiMethods = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace']

/** Check a route or documentation path without altering templates or trailing slashes. @param {string} path */
export function catalogPath(path) {
  if (
    typeof path !== 'string' ||
    !path.startsWith('/') ||
    path.includes('//') ||
    /[\\?#\s\p{Cc}]/u.test(path) ||
    /%(?![\da-f]{2})|%(?:0[\da-f]|1[\da-f]|2f|5c|7f)/iu.test(path) ||
    /\/(?:\.|%2e){1,2}(?:\/|$)/iu.test(path)
  ) {
    throw new Error('Invalid API path ' + path)
  }

  return path
}

/**
 * Index local routes in OpenAPI method notation. Keep the original metadata for the caller.
 * @template {{ method: string, path: string }} Entry
 * @param {readonly Entry[]} entries
 */
export function indexApiCatalog(entries) {
  if (!entries.length) {
    throw new Error('Empty API catalog')
  }

  /** @type {Map<string, Entry>} */
  const routes = new Map()

  for (const entry of entries) {
    const { method, path } = entry

    if (!apiMethods.includes(method)) {
      throw new Error('Invalid API method ' + method)
    }

    const key = method + ' ' + catalogPath(path)

    if (routes.has(key)) {
      throw new Error('Duplicate API route ' + key)
    }

    routes.set(key, entry)
  }

  return routes
}

/**
 * Compare only the operations in the selected contract. Metadata stays local to each adapter.
 * @param {ReadonlyMap<string, unknown>} expected
 * @param {ReadonlyMap<string, unknown>} actual
 */
export function assertApiCoverage(expected, actual) {
  if (actual.size !== expected.size) {
    throw new Error('Expected ' + expected.size + ' operations, found ' + actual.size)
  }

  for (const key of expected.keys()) {
    if (!actual.has(key)) {
      throw new Error('Missing operation for catalog entry ' + key)
    }
  }
}
