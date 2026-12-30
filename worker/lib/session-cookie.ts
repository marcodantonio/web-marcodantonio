/** Keep opaque session values intact, including padding and percent escapes. */
export function readCookie(header: string | null | undefined, name: string): string | undefined {
  if (!header) {
    return undefined
  }

  for (const part of header.split(';')) {
    const separator = part.indexOf('=')

    if (separator <= 0) {
      continue
    }

    // String.trim() alone also folds non-HTTP whitespace into a valid name.
    const key = part.slice(0, separator)

    if (key.trim() === name && !/[^\t\x20-\x7e]/u.test(key)) {
      const raw = part.slice(separator + 1)

      // Reject malformed bytes before trimming so a duplicate cannot replace this credential.
      if (/[^\t\x20-\x7e]/u.test(raw)) {
        return undefined
      }

      const value = raw.trim()

      return value.includes('\t') ? undefined : value
    }
  }

  return undefined
}

/** Decode URI-encoded cookies once, rejecting invalid escapes. */
export function readDecodedCookie(header: string | null | undefined, name: string): string | undefined {
  const value = readCookie(header, name)

  if (value === undefined) {
    return undefined
  }

  try {
    const decoded = decodeURIComponent(value)

    return /\p{Cc}/u.test(decoded) ? undefined : decoded
  } catch {
    return undefined
  }
}
