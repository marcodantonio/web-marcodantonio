/**
 * @typedef {{ success?: unknown, error?: unknown, errors?: unknown, results?: { columns?: unknown, rows?: unknown } }} RawResult
 */

/** cf can omit success. Any reported failure takes priority over results. @param {RawResult | null | undefined} entry */
export function d1Failed(entry) {
  return (
    (entry?.success !== undefined && entry.success !== true) ||
    entry?.error != null ||
    (entry?.errors !== undefined && (!Array.isArray(entry.errors) || entry.errors.length > 0))
  )
}

/** Convert the column-oriented cf d1 raw format without exposing values in errors. @param {RawResult | null | undefined} entry */
export function readD1Rows(entry, label = 'D1 query') {
  if (d1Failed(entry)) {
    throw new Error(label + ' failed')
  }

  const { columns, rows } = entry?.results ?? {}

  if (
    !Array.isArray(columns) ||
    columns.some((name) => typeof name !== 'string' || name.trim().length === 0) ||
    new Set(columns).size !== columns.length ||
    !Array.isArray(rows) ||
    rows.some((row) => !Array.isArray(row) || row.length !== columns.length)
  ) {
    throw new Error(label + ' payload is malformed')
  }

  return rows.map((row) => Object.fromEntries(columns.map((name, index) => [name, row[index]])))
}
