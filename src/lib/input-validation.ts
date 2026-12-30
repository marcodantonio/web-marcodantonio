/** Accept a decoded JSON object without dropping its unknown fields. */
export function isInputObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Check the raw string, including whitespace, before applying field-specific normalization. */
export function isInputString(value: unknown, maxLength = Infinity): value is string {
  return typeof value === 'string' && value.length <= maxLength
}

/** Narrow to an exact string from the caller's list, without trimming or coercion. */
export function isInputChoice<const T extends string>(value: unknown, choices: readonly T[]): value is T {
  return choices.some((choice) => choice === value)
}

/** Check inclusive bounds without converting strings or rounding fractions. */
export function isInputNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

/** Reject empty or oversized lists before validating each element, including sparse entries. */
export function isInputList<T>(value: unknown, maxItems: number, valid: (item: unknown) => item is T): value is T[] {
  if (!Array.isArray(value) || !value.length || value.length > maxItems) {
    return false
  }

  for (const item of value) {
    if (!valid(item)) {
      return false
    }
  }

  return true
}

/** Reject blank input without altering the original value. */
export function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}
