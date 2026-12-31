import { edgeAddress } from './lib/edge-address'
import { localizedHome } from './lib/home-language'
import { locale } from '../src/i18n/locales'
import { CROWD_PATH } from '@/features/explore/lib/steps'
import { sendContact } from './modules/contact'
import { varyByCredentials } from './lib/cache-public'
import { cvCache, preventStorage } from './lib/cache-policy'
import { healthCheck, readinessReply } from './lib/health'
import { apiNotFound, failure, json, secureResponse } from './lib/http-response'
import { fetchHandler } from './lib/fetch-handler'
import { NativeRouter, type MiddlewareHandler } from './lib/native-router'
import { isApiPath } from './lib/route-path'
import { logFailure } from './lib/safe-log'
import { rateLimitKey } from './lib/rate-limit-decision'
import { bindingFailure } from './lib/rate-limit-http'
import { joinCrowd } from './modules/crowd'
import { sendCv } from './modules/cv'
import { askPersonAI } from './modules/personai'
import { readScores, saveScore } from './modules/scores'
import { visits } from './modules/visits'
import { refuseOtherSites } from './lib/write-guard'

export { Crowd } from './modules/crowd'

function siteGuard(cache?: ReturnType<typeof cvCache>): MiddlewareHandler {
  return async ({ req, env }, next) => {
    const { pathname } = req.routingUrl()
    if (pathname === '/') return localizedHome(req.raw, locale)
    if (req.routeFailure || pathname === '/api/health') return next()
    const method = req.method === 'HEAD' ? 'GET' : req.method
    const key = rateLimitKey(
      edgeAddress((name) => req.header(name)),
      method + ':' + pathname
    )
    return (await bindingFailure(env.PUBLIC_RATE_LIMIT, key)) ?? (await cache?.match()) ?? next()
  }
}

/** Requests that no route answers. The static pages take them. */
const staticPages = new WeakSet<Request>()

function createRoutes(cache?: ReturnType<typeof cvCache>) {
  return new NativeRouter()
    .use('*', refuseOtherSites())
    .use('*', siteGuard(cache))
    .get('/api/health', () => json(healthCheck()))
    .get('/api/health/ready', ({ env }) => readinessReply(env.DB))
    .post('/api/contact', fetchHandler(sendContact))
    .post('/api/personai', fetchHandler(askPersonAI))
    .get('/api/scores', fetchHandler(readScores))
    .post('/api/scores', fetchHandler(saveScore))
    .post('/api/visits', fetchHandler(visits.save))
    .delete('/api/visits', fetchHandler(visits.forget))
    .get('/cv/it', () => sendCv('it'))
    .get('/cv/en', () => sendCv('en'))
    .get(CROWD_PATH, fetchHandler(joinCrowd))
    .notFound(({ req }) => {
      if (isApiPath(req.path)) return apiNotFound()
      staticPages.add(req.raw)
      return new Response(null, { status: 404 })
    })
    .onError((error, { req }) => {
      // Only the service-backed API routes share the compact server error.
      if (!isApiPath(req.path) || req.path === '/api/health') {
        throw error
      }

      logFailure('API request', 'internal_error')

      return failure('internal_error', 500)
    })
}

const routes = createRoutes()

/** Answers what changes with the request. Null leaves the address to the static pages. */
export async function answer(
  request: Request,
  env: Env,
  context?: Pick<ExecutionContext, 'waitUntil'>
): Promise<Response | null> {
  const cache = cvCache(request, context)
  const response = await (cache ? createRoutes(cache) : routes).fetch(request, env)

  if (staticPages.has(request)) {
    return null
  }

  if (response.status === 101) {
    return response
  }

  const published = cache?.publish(response)
  const secured = secureResponse(request, response)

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
