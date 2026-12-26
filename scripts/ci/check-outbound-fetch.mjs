import { join } from 'node:path'
import ts from 'typescript'
import { scanRuntimeFile } from './astro-fetch.mjs'
import { createAudit, initializer, literal, optionsOf, runAudit, syntax } from './outbound-fetch-ast.mjs'

/** @typedef {import('./outbound-fetch-ast.mjs').Resolve} Resolve */
/** @typedef {(request: NonNullable<ReturnType<typeof requestOf>>) => boolean} Transport */

const turnstile = route('POST', 'https://challenges.cloudflare.com/turnstile/v0/siteverify')
const resend = route('POST', 'https://api.resend.com/emails')

/** @type {Map<string, Transport>} */
const transports = new Map([
  ['src/lib/track.ts:send', route('POST', '/api/visits')],
  ['src/lib/track.ts:forgetVisits', route('DELETE', '/api/visits')],
  ['src/features/home/ask.tsx:request', route('POST', '/api/personai')],
  ['src/features/home/contact.tsx:deliver', route('POST', '/api/contact')],
  ['src/features/explore/lib/engine.ts:loadWorld', route('GET', '/explore/world.bin')],
  [
    'src/features/explore/scores.tsx:Scores',
    ({ target, method }) => method === 'GET' && syntax(target) === '`/api/scores?game=${game}`',
  ],
  ['src/features/explore/scores.tsx:send', route('POST', '/api/scores')],
  [
    'worker/lib/turnstile.ts:verifyTurnstile',
    (request) =>
      turnstile(request) &&
      literal(request.options?.get('redirect')) === 'error' &&
      syntax(request.options?.get('signal')) === 'AbortSignal.timeout(10000)',
  ],
  [
    'worker/modules/contact.ts:sendViaResend',
    (request) =>
      resend(request) &&
      literal(request.options?.get('redirect')) === 'manual' &&
      syntax(request.options?.get('signal')) === 'AbortSignal.timeout(10000)',
  ],
  [
    'worker/modules/cv.ts:sendCv',
    ({ target, method, resolve }) => {
      if (method !== 'GET' || !ts.isCallExpression(target) || syntax(target) !== 'getCvSourceUrl(lang)') {
        return false
      }

      const binding = resolve(target.expression)

      return (
        !!binding &&
        ts.isImportSpecifier(binding) &&
        !binding.propertyName &&
        literal(binding.parent.parent.parent.moduleSpecifier) === '@/lib/cv'
      )
    },
  ],
])

const forwards = new Set([
  'worker/index.ts:fetch:astro.fetch(request, env, context)',
  'worker/api.ts:fetch:env.ASSETS.fetch(request)',
  "worker/modules/crowd.ts:joinCrowd:env.CROWD.getByName('map').fetch(request)",
])

/** @param {ts.Node} node @param {Resolve} resolve */
function constant(node, resolve) {
  return literal(initializer(node, resolve) ?? node)
}

/** @param {string} verb @param {string} url @returns {Transport} */
function route(verb, url) {
  return ({ target, method, resolve }) => method === verb && constant(target, resolve) === url
}

/** @param {ts.CallExpression} call @param {ts.SignatureDeclaration} owner @param {Resolve} resolve */
function requestOf(call, owner, resolve) {
  const [target, init] = call.arguments

  if (!target || call.arguments.length > 2 || (init && !ts.isObjectLiteralExpression(init))) {
    return
  }

  const options = init ? optionsOf(init) : new Map()
  const method = options && (options.has('method') ? literal(options.get('method')) : 'GET')

  return { target, init, owner, resolve, options, method }
}

/** @param {import('./outbound-fetch-ast.mjs').FetchCall} request */
function approved({ key, call, owner, resolve }) {
  if (ts.isPropertyAccessExpression(call.expression)) {
    return forwards.has(key + ':' + syntax(call))
  }

  const request = ts.isIdentifier(call.expression) && requestOf(call, owner, resolve)

  return !!request && !!transports.get(key)?.(request)
}

/**
 * Audit the transport policy using the shared parser without evaluating application code.
 * @param {string} file
 * @param {string} source
 */
export function checkOutboundFetch(file, source) {
  const audit = createAudit(file, source, approved, 'use the approved transport for this route')

  return scanRuntimeFile(file, source, audit)
}

if (import.meta.main) {
  runAudit(join(import.meta.dirname, '../..'), checkOutboundFetch, 'Verified browser and Worker fetch transports.')
}
