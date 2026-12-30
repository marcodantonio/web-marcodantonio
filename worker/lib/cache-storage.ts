/** Prevent browser and edge storage without changing cookies, validators or retry metadata. */
export function preventStorage(headers: Headers) {
  const privateResponse = headers
    .get('Cache-Control')
    ?.toLowerCase()
    .split(',')
    .some((field) => /^private(?:\s*=|$)/u.test(field.trim()))
  headers.set('Cache-Control', privateResponse ? 'private, no-store' : 'no-store')

  for (const name of [
    'Age',
    'Cache-Key',
    'X-Cache-Key',
    'Cache-Status',
    'CF-Cache-Status',
    'Cache-Tag',
    'CDN-Cache-Control',
    'Cloudflare-CDN-Cache-Control',
    'Surrogate-Control',
    'Surrogate-Key',
    'Expires',
  ]) {
    headers.delete(name)
  }
}
