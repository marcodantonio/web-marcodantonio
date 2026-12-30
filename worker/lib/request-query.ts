/** Match URLSearchParams.get for duplicate decoded names, including prototype keys. */
export function requestQuery(search: URLSearchParams, name?: string) {
  if (name !== undefined) {
    return name ? (search.get(name) ?? undefined) : undefined
  }

  const values: Record<string, string> = Object.create(null)

  for (const [key, value] of search) {
    if (key && !Object.hasOwn(values, key)) {
      values[key] = value
    }
  }

  return values
}
