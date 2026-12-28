import { parseInputText } from './input-validation'

/** Validate the trimmed length without replacing the original form or JSON field. */
export function validateString(value: unknown, maxLength: number): value is string {
  return parseInputText(value, { maxLength }) !== undefined
}
