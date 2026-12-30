import { preventStorage } from './cache-storage.ts'

const credentialFields = 'Cookie, Authorization'
const credentials = credentialFields.toLowerCase()

/** Exclude credentials, partial requests and tenant-specific reads. */
export function anonymousRead(request: Request) {
  return (
    (request.method === 'GET' || request.method === 'HEAD') &&
    !request.headers
      .get('Cache-Control')
      ?.split(',')
      .some((directive) => directive.trim().toLowerCase() === 'no-store') &&
    ![
      'Cookie',
      'Authorization',
      'Proxy-Authorization',
      'X-API-Key',
      'X-Tenant-Context',
      'X-CSRF-Token',
      'CF-Access-Jwt-Assertion',
      'CF-Access-Client-Id',
      'CF-Access-Client-Secret',
      'CF-Access-Authenticated-User-Email',
      'Range',
    ].some((name) => request.headers.has(name))
  )
}

/** Static assets and dynamic responses must both exclude personalized or conflicting edge metadata. */
export function shareableHeaders(headers: Headers) {
  const vary = headers.get('Vary')?.toLowerCase()

  return (
    ![
      'Set-Cookie',
      'Content-Range',
      'WWW-Authenticate',
      'Authentication-Info',
      'Proxy-Authenticate',
      'Proxy-Authentication-Info',
      'Clear-Site-Data',
      'Access-Control-Allow-Credentials',
      'CDN-Cache-Control',
      'Cloudflare-CDN-Cache-Control',
      'Surrogate-Control',
    ].some((name) => headers.has(name)) &&
    (vary === undefined ||
      vary === 'accept-encoding' ||
      vary === credentials ||
      vary === 'accept-encoding, ' + credentials)
  )
}

/** Require an explicit, unambiguous lifetime and only supported Vary fields. */
export function publicResponse(response: Response) {
  const { headers } = response
  const directives = headers
    .get('Cache-Control')
    ?.toLowerCase()
    .split(',')
    .map((field) => field.trim())

  return (
    response.status === 200 &&
    directives?.includes('public') &&
    new Set(directives.map((field) => field.split('=', 1)[0])).size === directives.length &&
    directives.some((field) => /^max-age=\d+$/u.test(field)) &&
    directives.every(
      (field) => field === 'public' || /^(?:s-maxage|max-age|stale-while-revalidate)=\d+$/u.test(field)
    ) &&
    shareableHeaders(headers)
  )
}

/** Add the credential fields only once across Worker and Astro middleware. */
export function varyByCredentials(headers: Headers) {
  const vary = headers.get('Vary')?.toLowerCase()

  if (vary === undefined || vary === 'accept-encoding') {
    headers.append('Vary', credentialFields)
  }
}

/** The site must opt in after checking the route, representation and any tenant restrictions. */
export function allowPublicCache(request: Request, response: Response, published: boolean) {
  if (!eligibleForCache(request, response, published)) {
    preventStorage(response.headers)

    return false
  }

  varyByCredentials(response.headers)

  return true
}

export function eligibleForCache(request: Request, response: Response, published: boolean) {
  return published && anonymousRead(request) && publicResponse(response)
}
