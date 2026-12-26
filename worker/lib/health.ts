/** Report the current probe result without exposing bindings or request data. */
export function healthCheck(ok = true) {
  return { ok, timestamp: new Date().toISOString() }
}
