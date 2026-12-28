import { parseInputText } from './input-validation.ts'

/** Reject invalid UTF-8 before JSON parsing can turn damaged input into valid text. */
export function decodeJson(bytes: Uint8Array, allowEmpty = false): unknown {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)

  if (allowEmpty && parseInputText(text) === undefined) {
    return {}
  }

  return JSON.parse(text)
}

/** Route schemas own validation errors. Only malformed input uses the decoding error policy. */
export function parseJsonInput<T>(
  bytes: Uint8Array,
  schema: { parse(value: unknown): T } | ((value: unknown) => value is T),
  options: { allowEmpty?: boolean | undefined; invalidJson?: () => Error } = {}
): T {
  let value: unknown

  try {
    value = decodeJson(bytes, options.allowEmpty)
  } catch (error) {
    throw options.invalidJson?.() ?? error
  }

  if (typeof schema !== 'function') {
    return schema.parse(value)
  }

  if (!schema(value)) {
    throw new TypeError('Invalid JSON input shape')
  }

  return value
}
