import { edgeAddress } from './lib/edge-address'
import { localizedHome } from './lib/home-language'
import { locale } from '../src/i18n/locales'
import { CROWD_PATH } from '@/features/explore/lib/steps'
import { sendContact } from './modules/contact'
import { varyByCredentials } from './lib/cache-public'
import { cvCache, preventStorage } from './lib/cache-policy'
import { healthCheck } from './lib/health'
import { apiNotFound, failure, json, secureResponse } from './lib/http-response'
import { NativeRouter, type MiddlewareHandler } from './lib/native-router'
import { isApiPath } from './lib/route-path'
import { routePolicy } from './lib/route-policy'
import { routingPath } from './lib/route-selection'
import { logFailure } from './lib/safe-log'
import { bindingFailure } from './lib/rate-limit-http'
import { joinCrowd } from './modules/crowd'
import { sendCv } from './modules/cv'
import { askPersonAI } from './modules/personai'
import { readScores, saveScore } from './modules/scores'
import { visits } from './modules/visits'

export { Crowd } from './modules/crowd'

function siteGuard(cache?: ReturnType<typeof cvCache>): MiddlewareHandler {
  return async ({ req, env, url, method, matched }, next) => {
    const { pathname } = url
    if (pathname === '/') return localizedHome(req.raw, locale)
    if (!matched || pathname === '/api/health') return next()
    const address = edgeAddress((name) => req.header(name)) ?? 'anonymous'
    const key = method + ':' + pathname + ':' + address
    return (await bindingFailure(env.PUBLIC_RATE_LIMIT, key)) ?? (await cache?.match()) ?? next()
  }
}

function createDispatch(cache?: ReturnType<typeof cvCache>) {
  const routes = new NativeRouter<Env>()
    .use('*', siteGuard(cache))
    .get('/api/health', () => json(healthCheck()))
    .post('/api/contact', sendContact)
    .post('/api/personai', askPersonAI)
    .get('/api/scores', readScores)
    .post('/api/scores', saveScore)
    .post('/api/visits', visits.save)
    .delete('/api/visits', visits.forget)
    .get('/cv/it', () => sendCv('it'))
    .get('/cv/en', () => sendCv('en'))
    .get(CROWD_PATH, joinCrowd)
  return routes.handler({
    ...routePolicy,
    onHandlerError(error, { pathname }) {
      // Only the service-backed API routes share the compact server error.
      if (!isApiPath(pathname) || pathname === '/api/health') {
        throw error
      }

      logFailure('API request', 'internal_error')

      return failure('internal_error', 500)
    },
  })
}

const dispatch = createDispatch()

/** Answers what changes with the request. Null leaves the address to the static pages. */
export async function answer(
  request: Request,
  env: Env,
  context?: Pick<ExecutionContext, 'waitUntil'>
): Promise<Response | null> {
  const cache = cvCache(request, context)
  const handle = cache ? createDispatch(cache) : dispatch
  const response =
    (await handle(request, env)) ?? (isApiPath(routingPath(new URL(request.url).pathname)) ? apiNotFound() : null)

  if (!response || response.status === 101) {
    return response
  }

  const published = cache?.publish(response)
  const secured = secureResponse(request, response, {
    permissions: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()',
  })

  if (published) {
    varyByCredentials(secured.headers)
  } else {
    preventStorage(secured.headers)
  }

  return secured
}

export default {
  fetch: async (request, env, context?: ExecutionContext) =>
    (await answer(request, env, context)) ?? env.ASSETS.fetch(request),
} satisfies ExportedHandler<Env>
