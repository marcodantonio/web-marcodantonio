/** Compare nested keys, list positions and named variables independently of word order. */
export function translationKeys(value: unknown, location = '$'): string[] {
  if (typeof value === 'string') {
    const placeholder = /\{\{\s*[\w.-]+\s*\}\}|\{\s*[\w.-]+\s*\}/gu

    if (/[{}]/u.test(value.replace(placeholder, ''))) {
      throw new Error('Invalid translation placeholder at ' + location)
    }

    const variables = value.match(placeholder) ?? []

    return [`string(${[...new Set(variables)].sort().join(',')})`]
  }

  if (!value || typeof value !== 'object') {
    return [value === null ? 'null' : typeof value]
  }

  const kind = Array.isArray(value) ? 'array' : 'object'

  return [
    kind,
    ...Object.entries(value)
      .flatMap(([key, child]) => translationKeys(child, location + '.' + key).map((path) => `${key}.${path}`))
      .sort(),
  ]
}
