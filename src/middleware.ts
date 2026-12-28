import type { MiddlewareHandler } from 'astro'

/** Explicit page paths select the locale. Keep the requested URL regardless of browser language. */
export const onRequest: MiddlewareHandler = (_context, next) => next()
