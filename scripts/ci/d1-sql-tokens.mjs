const quoteStarts = new Set(["'", '"', '`', '['])

/** @param {string} token */
export function startsQuote(token) {
  return quoteStarts.has(token)
}

/** @param {string} sql @param {number} start */
function quotedEnd(sql, start) {
  const close = sql[start] === '[' ? ']' : sql[start]
  let index = start + 1

  while (index < sql.length) {
    const end = sql.indexOf(close, index)

    if (end < 0) {
      break
    }

    // SQLite escapes quotes by doubling them. Bracketed names end at the first closing bracket.
    if (close === ']' || sql[end + 1] !== close) {
      return end + 1
    }

    index = end + 2
  }

  throw new Error('Unterminated quoted token in D1 schema')
}

/** Reject truncated input before SQLite processes it. @param {string} sql */
export function rejectNul(sql) {
  // sqlite3_exec stops at a NUL and silently discards the rest of the migration.
  if (sql.includes('\0')) {
    throw new Error('Invalid NUL in D1 schema')
  }
}

/** Keep quoted values and operators intact while dropping comments and whitespace. @param {string} sql */
export function* sqlTokens(sql) {
  rejectNul(sql)

  // Match at the cursor. Keep compound operators and blob literals intact.
  const token =
    /[\t\n\f\r \uFEFF]+|--[^\n]*|\/\*|[xX]'[\da-fA-F]*'|[\w$\u0080-\u{10FFFF}]+|->>?|\|\||==|!=|<>|<=|>=|<<|>>|./suy

  while (token.lastIndex < sql.length) {
    const start = token.lastIndex
    const part = token.exec(sql)?.[0]

    if (!part) {
      throw new Error('Invalid token in D1 schema')
    }

    if (/^[\t\n\f\r \uFEFF]|^--/u.test(part)) {
      continue
    }

    if (part === '/*') {
      const end = sql.indexOf('*/', token.lastIndex)

      if (end < 0) {
        throw new Error('Unterminated comment in D1 schema')
      }

      token.lastIndex = end + 2
      continue
    }

    if (startsQuote(part)) {
      token.lastIndex = quotedEnd(sql, start)
      yield sql.slice(start, token.lastIndex)
    } else {
      yield part
    }
  }
}
