/** Only a plain HTTP loopback address is local work. A published site never has one. */
export function isLocalUrl({ protocol, hostname }: URL) {
  return protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
}
