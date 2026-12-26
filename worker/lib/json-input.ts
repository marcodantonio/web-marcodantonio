/** Reject invalid UTF-8 before JSON parsing can turn damaged input into valid text. */
export function decodeJson(bytes: Uint8Array, allowEmpty = false): unknown {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)

  if (allowEmpty && text.trim() === '') {
    return {}
  }

  return JSON.parse(text)
}
