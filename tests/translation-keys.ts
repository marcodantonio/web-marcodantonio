/** Compare nested keys, list positions and named variables independently of word order. */
export function translationKeys(value: unknown): string[] {
  if (typeof value === 'string') {
    const variables = value.match(/\{\{?\s*[\w.]+\s*\}\}?/gu) ?? []

    return [`string(${[...new Set(variables)].sort().join(',')})`]
  }

  if (!value || typeof value !== 'object') {
    return [typeof value]
  }

  const kind = Array.isArray(value) ? 'array' : 'object'

  return [
    kind,
    ...Object.entries(value)
      .flatMap(([key, child]) => translationKeys(child).map((path) => `${key}.${path}`))
      .sort(),
  ]
}
