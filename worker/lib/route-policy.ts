/** HEAD can use GET. Known paths report unsupported methods with an Allow header. */
export const routePolicy = { head: 'implicit', methodMismatch: 'method-not-allowed' } as const

/** Match decoded literals against the method table without folding separators. */
export const routeSource = { kind: 'exact' } as const
