import { getCvDownloadFilename } from '@/lib/cv'
import { hosts } from './hosts'
import { anonymousRead, eligibleForCache } from './cache-public'

export { preventStorage } from './cache-storage'

function publicCv(request: Request) {
  if (
    request.method !== 'GET' ||
    !anonymousRead(request) ||
    [
      'Cache-Control',
      'Pragma',
      'If-None-Match',
      'If-Modified-Since',
      'If-Range',
      'If-Match',
      'If-Unmodified-Since',
    ].some((name) => request.headers.has(name))
  ) {
    return
  }

  const url = new URL(request.url)

  if (url.protocol !== 'https:' || !hosts.includes(url.host) || request.url !== url.origin + url.pathname) {
    return
  }

  if (url.pathname === '/cv/it') {
    return 'it'
  }

  return url.pathname === '/cv/en' ? 'en' : undefined
}

// The shared DOM types omit the default cache provided by the Worker runtime.
function workerCache() {
  return (caches as CacheStorage & { readonly default: Cache }).default
}

async function storeCopy(key: Request, copy: Response) {
  try {
    await workerCache().put(key, copy)
  } catch {
    // Drop the unread side of the tee when a cache refuses the stream.
    if (!copy.bodyUsed) {
      void copy.body?.cancel().catch(() => undefined)
    }
  }
}

/** Only an unconditional, anonymous PDF can be read or written. A hit never extends its lifetime. */
export function cvCache(request: Request, context?: Pick<ExecutionContext, 'waitUntil'>) {
  const language = publicCv(request)

  if (!language) {
    return
  }

  // Older entries may have normalized partial upstream responses to 200.
  const key = new Request(request.url + '?cv-cache=v2')
  let refill = false
  const valid = (reply: Response) =>
    eligibleForCache(request, reply, Boolean(language)) &&
    reply.headers.get('Content-Type') === 'application/pdf' &&
    reply.headers.get('Content-Disposition') === `attachment; filename="${getCvDownloadFilename(language)}"`

  return {
    async match() {
      if (!context) {
        return
      }

      try {
        const hit = await workerCache().match(key)

        if (hit && valid(hit) && hit.body) {
          return hit
        }

        if (hit?.body) {
          void hit.body.cancel().catch(() => undefined)
        }

        if (hit) {
          // Finish eviction before a fresh download can replace the same key.
          await workerCache().delete(key)
        }

        refill = true
      } catch {
        // Cache availability must not decide whether a download succeeds.
      }

      return undefined
    },
    publish(response: Response) {
      if (!valid(response) || !response.body) {
        return false
      }

      if (refill && context) {
        try {
          context.waitUntil(storeCopy(key, response.clone()))
        } catch {
          // A missing execution context or cache cannot invalidate a successful download.
        }
      }

      return true
    },
  }
}
