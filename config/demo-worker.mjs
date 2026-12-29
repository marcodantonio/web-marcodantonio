import { cloudflare } from '@cloudflare/vite-plugin'
import { join } from 'node:path'
import { createServer } from 'vite'

const sharedRoutes = ['GET /api/health', 'HEAD /api/health', 'POST /api/visits', 'DELETE /api/visits']

/** Only loopback requests for the selected site may reach the compiled Worker. */
export function demoRequest({ method, url, headers }, profile, origin) {
  if (headers.host !== new URL(origin).host || (headers.origin && headers.origin !== origin)) {
    return false
  }

  if (!url.startsWith('/') || url.startsWith('//') || url.includes('\\')) {
    return false
  }

  const { pathname } = new URL(url, origin)

  if (/^\/(?:@|\.|cv(?:\/|$))/u.test(pathname) || /%|\/\//u.test(pathname)) {
    return false
  }

  if (!/^\/api(?:\/|$)/u.test(pathname)) {
    return method === 'GET' || method === 'HEAD'
  }

  if (
    ['same-site', 'cross-site'].includes(headers['sec-fetch-site']) ||
    (method !== 'GET' && method !== 'HEAD' && headers.origin !== origin)
  ) {
    return false
  }

  const route = method + ' ' + pathname

  return sharedRoutes.includes(route) || profile.routes.includes(route)
}

/** Rebuild the binding list instead of passing through provider secrets or delivery bindings. */
export function localBindings(env, profile, origin) {
  const url = new URL(origin)

  if (
    url.protocol !== 'http:' ||
    url.origin !== origin ||
    !url.port ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.hostname !== profile.hostname
  ) {
    throw new Error('Invalid loopback origin')
  }

  const rateLimit = env.PUBLIC_RATE_LIMIT

  if (env.DB?.type !== 'd1' || rateLimit?.type !== 'rate-limit') {
    throw new Error('Missing DB or public rate limit')
  }

  return {
    ASSETS: env.ASSETS,
    DB: env.DB,
    PUBLIC_RATE_LIMIT: rateLimit,
    ...profile.bindings({ origin, env }),
  }
}

/** Serve only the private copy of the build, without Vite environment files or remote bindings. */
export function demoConfig({ host, port, profile, origin, state, persistTo, assets, bundle, entrypoint }) {
  return {
    configFile: false,
    envDir: false,
    mode: 'development',
    cacheDir: join(state, 'vite-cache'),
    publicDir: assets,
    server: { host, port, strictPort: true, watch: null, hmr: false, cors: false, fs: { allow: [assets, bundle] } },
    plugins: [
      {
        name: 'local-demo-routes',
        enforce: 'pre',
        configureServer(vite) {
          vite.middlewares.use((request, response, next) => {
            response.setHeader('X-Frame-Options', 'DENY')
            response.setHeader('X-Content-Type-Options', 'nosniff')
            response.setHeader('Referrer-Policy', 'same-origin')

            if (demoRequest(request, profile, origin)) {
              return next()
            }

            response.writeHead(403, { 'Cache-Control': 'no-store' })
            response.end()
          })
        },
      },
      cloudflare({
        persistState: { path: persistTo },
        inspectorPort: false,
        remoteBindings: false,
        types: { generate: false },
        config: (loaded) => ({
          ...loaded,
          worker: { ...loaded.worker, entrypoint, env: localBindings(loaded.worker.env, profile, origin) },
        }),
      }),
    ],
  }
}

/** Close Vite resources on both failed and normal startup paths. */
export async function serveDemo(options) {
  const server = await createServer(demoConfig(options))

  try {
    await server.listen()
  } catch (error) {
    await server.close()
    throw error
  }

  return () => server.close()
}
