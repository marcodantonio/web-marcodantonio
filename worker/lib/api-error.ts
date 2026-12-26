type PublicError = { code: string; message?: string }

/** Keep HTTP status separate from public fields and omit only absent details. */
export function apiError<S extends number, E extends PublicError, D>(status: S, fields: E, details?: D) {
  return { status, error: { ...fields, ...(details === undefined ? {} : { details }) } }
}
