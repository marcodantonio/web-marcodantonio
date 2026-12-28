import { homePath, LANG_COOKIE, preferredLang } from '@/lib/locale'
import { CROWD_PATH } from '@/features/explore/lib/steps'
import { sendContact } from './modules/contact'
import { varyByCredentials } from './lib/cache-public'
import { cvCache, preventStorage } from './lib/cache-policy'
import { healthCheck } from './lib/health'
import { failure, json, secureResponse } from './lib/http-response'
import { createRouter, type Handler } from './lib/native-router'
import { isApiPath } from './lib/route-path'
import { routePolicy } from './lib/route-policy'
import { routingPath } from './lib/route-selection'
import { logFailure } from './lib/safe-log'
import { bindingFailure } from './lib/rate-limit'
import { readCookie } from './lib/cookies'
import { joinCrowd } from './modules/crowd'
import { sendCv } from './modules/cv'
import { askPersonAI } from './modules/personai'
import { readScores, saveScore } from './modules/scores'
import { forgetVisitor, saveVisits } from './modules/visits'

export { Crowd } from './modules/crowd'

const ROUTES: Record<string, Record<string, Handler>> = {
  '/api/health': { GET: () => json(healthCheck()) },
  '/api/contact': { POST: sendContact },
  '/api/personai': { POST: askPersonAI },
  '/api/scores': { GET: readScores, POST: saveScore },
  '/api/visits': { POST: saveVisits, DELETE: forgetVisitor },
  '/cv/it': { GET: () => sendCv('it') },
  '/cv/en': { GET: () => sendCv('en') },
  [CROWD_PATH]: { GET: joinCrowd },
}

/** The first page is Italian. A visitor who prefers English goes to the English one. */
function chooseHome(headers: Headers, search: string): Response | null {
  const lang = preferredLang(readCookie(headers, LANG_COOKIE), headers.get('accept-language'))

  return lang === 'it' ? null : new Response(null, { status: 307, headers: { Location: homePath(lang) + search } })
}

function createDispatch(cache?: ReturnType<typeof cvCache>) {
  return createRouter(ROUTES, {
    ...routePolicy,
    beforeMatch: (request, _env, url) => (url.pathname === '/' ? chooseHome(request.headers, url.search) : undefined),
    async beforeHandler(request, env, { pathname }, method) {
      if (pathname === '/api/health') {
        return undefined
      }

      // Only registered methods consume quota. Implicit HEAD shares the GET budget.
      const address = request.headers.get('cf-connecting-ip')?.trim() || 'anonymous'
      const key = `${method}:${pathname}:${address}`

      return (await bindingFailure(env.PUBLIC_RATE_LIMIT, key)) ?? cache?.match()
    },
    onHandlerError(error, { pathname }) {
      // Only the service-backed API routes share the compact availability error.
      if (!isApiPath(pathname) || pathname === '/api/health') {
        throw error
      }

      logFailure('API request', 'failed')

      return failure('failed', 503)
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
    (await handle(request, env)) ??
    (isApiPath(routingPath(new URL(request.url).pathname)) ? failure('not_found', 404) : null)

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
