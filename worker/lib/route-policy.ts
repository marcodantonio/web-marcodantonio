/** Resolve the most specific path, then run its middleware and handlers in registration order. */
export const routePolicy = { head: 'implicit', methodMismatch: 'method-not-allowed' } as const
export const routeSource = { kind: 'ordered', separators: 'preserve', literals: 'decoded' } as const
