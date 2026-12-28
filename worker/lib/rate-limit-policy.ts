/** Native bindings report only success, so Retry-After uses the configured period. */
export const nativeRateLimitPeriod = 60

/** Keep each site's environment-specific namespace and quota intact. */
export function nativeRateLimit(namespace: string, limit: number) {
  if (!namespace || namespace.trim() !== namespace) {
    throw new RangeError('Invalid rate limit namespace')
  }

  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError('Invalid rate limit quota')
  }

  return { namespace, simple: { limit, period: nativeRateLimitPeriod } } as const
}
