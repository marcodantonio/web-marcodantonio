import { isInputString } from '../../src/lib/input-validation.ts'

export { isInputObject } from '../../src/lib/input-validation.ts'

/** Reject blank fields and apply the length limit to the exact string returned to the caller. */
export function parseInputText(
  value: unknown,
  options: { maxLength?: number; preserveWhitespace?: boolean } = {}
): string | undefined {
  if (!isInputString(value)) {
    return
  }

  const trimmed = value.trim()

  if (!trimmed) {
    return
  }

  const text = options.preserveWhitespace ? value : trimmed

  return isInputString(text, options.maxLength) ? text : undefined
}
