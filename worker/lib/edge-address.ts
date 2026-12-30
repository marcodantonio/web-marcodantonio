/** Never identify an anonymous visitor from a browser-controlled forwarding chain. */
export function edgeAddress(read: (name: string) => string | null | undefined): string | null {
  const address = read('cf-connecting-ip')?.trim()
  return address && !address.includes(',') ? address : null
}
