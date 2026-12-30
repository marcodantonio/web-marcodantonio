import { approvedVisits } from './outbound-fetch-visits.mjs'
import ts from 'typescript'
import { initializer, literal, optionsOf, syntax } from './outbound-fetch-ast.mjs'

/** @typedef {import('./outbound-fetch-ast.mjs').Resolve} Resolve */
/** @typedef {(request: NonNullable<ReturnType<typeof requestOf>>) => boolean} Transport */

/** @param {ts.Node} node @param {Resolve} resolve */
export function constant(node, resolve) {
  return literal(initializer(node, resolve) ?? node)
}

/** @param {string} verb @param {string} url @returns {Transport} */
export function route(verb, url) {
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

/**
 * @param {Map<string, Transport>} transports
 * @param {Set<string>} forwards
 */
export function transportPolicy(transports, forwards) {
  /** @param {import('./outbound-fetch-ast.mjs').FetchCall} request */
  return function approved(request) {
    const { key, call, owner, resolve } = request
    if (key.startsWith('src/lib/visit-request.ts:')) return approvedVisits(request)
    if (ts.isPropertyAccessExpression(call.expression)) {
      return forwards.has(key + ':' + syntax(call))
    }

    const transport = ts.isIdentifier(call.expression) && requestOf(call, owner, resolve)

    return !!transport && !!transports.get(key)?.(transport)
  }
}
