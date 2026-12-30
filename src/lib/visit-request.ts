const endpoint = '/api/visits'

/** Only the local CSRF issuer varies by site. Never forward arbitrary caller headers. */
export function visitRequest(readCsrf?: () => string | null) {
  return function requestVisits(url: string, options: RequestInit) {
    if (url !== endpoint || (options.method !== 'POST' && options.method !== 'DELETE'))
      throw new Error('Invalid visit request')
    const headers = new Headers()
    const csrf = readCsrf?.()
    if (csrf) headers.set('X-CSRF-Token', csrf)
    if (options.method === 'POST') headers.set('Content-Type', 'application/json')
    return fetch(endpoint, {
      method: options.method,
      body: options.method === 'POST' ? (options.body ?? null) : null,
      headers,
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      keepalive: true,
      referrerPolicy: 'origin',
    })
  }
}
