import { route, transportPolicy } from './fetch-transport.mjs'
import ts from 'typescript'
import { scanRuntimeFile } from './astro-fetch.mjs'
import { createAudit, literal, auditWorkspace, syntax } from './outbound-fetch-ast.mjs'
import { auditSiteverifyBuilder, auditSiteverifyTransport } from './outbound-fetch-turnstile.mjs'

/** @typedef {import('./fetch-transport.mjs').Transport} Transport */

/** @type {Map<string, Transport>} */
const transports = new Map([
  ['src/features/home/ask.ts:request', route('POST', '/api/personai')],
  ['src/features/home/contact.ts:deliver', route('POST', '/api/contact')],
  ['src/features/explore/lib/engine.ts:loadWorld', route('GET', '/explore/world.bin')],
  [
    'src/features/explore/scores.ts:refresh',
    ({ target, method }) =>
      method === 'GET' &&
      ts.isBinaryExpression(target) &&
      target.operatorToken.kind === ts.SyntaxKind.PlusToken &&
      literal(target.left) === '/api/scores?game=' &&
      ts.isIdentifier(target.right) &&
      target.right.text === 'game',
  ],
  ['src/features/explore/scores.ts:bindScores', route('POST', '/api/scores')],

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
  'worker/api.ts:answer:(cache ? createRoutes(cache) : routes).fetch(request, env)',
  'worker/api.ts:fetch:env.ASSETS.fetch(request)',
  "worker/modules/crowd.ts:joinCrowd:env.CROWD.getByName('map').fetch(request)",
])

const approved = transportPolicy(transports, forwards)

/**
 * Audit the transport policy using the shared parser without evaluating application code.
 * @param {string} file
 * @param {string} source
 */
export function checkOutboundFetch(file, source) {
  if (file === 'worker/lib/turnstile-transport.ts') return auditSiteverifyTransport(source)
  const audit = createAudit(file, source, approved, 'use the approved transport for this route', 8027)

  auditSiteverifyBuilder(file, source, audit.report)

  return scanRuntimeFile(file, source, audit)
}

if (import.meta.main) {
  auditWorkspace(checkOutboundFetch)
}
