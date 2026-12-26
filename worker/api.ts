import { homePath, LANG_COOKIE, preferredLang } from '@/lib/locale'
import { CROWD_PATH } from '@/features/explore/lib/steps'
import { sendContact } from './modules/contact'
import { healthCheck } from './lib/health'
import { applyHttpSecurity } from './lib/http-security'
import { readCookie } from './lib/cookies'
import { joinCrowd } from './modules/crowd'
import { sendCv } from './modules/cv'
import { askPersonAI } from './modules/personai'
import { readScores, saveScore } from './modules/scores'
import { forgetVisitor, saveVisits } from './modules/visits'

export { Crowd } from './modules/crowd'

type Handler = (request: Request, env: Env) => Response | Promise<Response>

const ROUTES: Record<string, Record<string, Handler>> = {
  '/api/health': { GET: () => Response.json(healthCheck(), { headers: { 'Cache-Control': 'no-store' } }) },
  '/api/contact': { POST: sendContact },
  '/api/personai': { POST: askPersonAI },
  '/api/scores': { GET: readScores, POST: saveScore },
  '/api/visits': { POST: saveVisits, DELETE: forgetVisitor },
  '/cv/it': { GET: () => sendCv('it') },
  '/cv/en': { GET: () => sendCv('en') },
  [CROWD_PATH]: { GET: joinCrowd },
}

/** The first page is Italian. A visitor who prefers English goes to the English one. */
function chooseHome({ url, headers }: Request): Response | null {
  const lang = preferredLang(readCookie(headers, LANG_COOKIE), headers.get('accept-language'))

  return lang === 'it'
    ? null
    : new Response(null, { status: 307, headers: { Location: homePath(lang) + new URL(url).search } })
}

/** Answers what changes with the request. Null leaves the address to the static pages. */
export async function answer(request: Request, env: Env): Promise<Response | null> {
  const response = await route(request, env)

  if (!response || response.status === 101) {
    return response
  }

  // Durable Object responses can have immutable headers.
  const secured = new Response(response.body, response)
  applyHttpSecurity(secured.headers, {
    secure: request.url.startsWith('https://'),
    permissions: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), display-capture=()',
  })

  return secured
}

async function route(request: Request, env: Env): Promise<Response | null> {
  const { pathname } = new URL(request.url)

  if (pathname === '/') {
    return chooseHome(request)
  }

  const methods = ROUTES[pathname]

  if (!methods) {
    return null
  }

  const handler = methods[request.method === 'HEAD' ? 'GET' : request.method]

  return handler
    ? handler(request, env)
    : new Response(null, { status: 405, headers: { Allow: Object.keys(methods).join(', ') } })
}

export default {
  fetch: async (request, env) => (await answer(request, env)) ?? env.ASSETS.fetch(request),
} satisfies ExportedHandler<Env>
