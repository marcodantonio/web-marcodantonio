/**
 * Never identify an anonymous visitor from a browser-controlled forwarding chain.
 * A zone can remove the address. Then the visitors share one bucket of `rateLimitKey`, or the site refuses
 * a protected operation with 503 `client_ip_unavailable` when it has another identity from the zone.
 */
export function edgeAddress(read: (name: string) => string | null | undefined): string | null {
  const address = read('cf-connecting-ip')?.trim()
  return address && !address.includes(',') ? address : null
}
