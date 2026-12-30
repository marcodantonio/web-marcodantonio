import ts from 'typescript'
import { initializer, literal, optionsOf, syntax } from './outbound-fetch-ast.mjs'

/** @param {import('./outbound-fetch-ast.mjs').FetchCall} request */
export function approvedVisits({ key, call, resolve, owner }) {
  const [target, init] = call.arguments
  if (key !== 'src/lib/visit-request.ts:requestVisits' || call.arguments.length !== 2 || !target || !init) return false
  if (!ts.isIdentifier(call.expression) || call.expression.text !== 'fetch') return false
  if (!ts.isFunctionExpression(owner) || !ts.isBlock(owner.body)) return false
  const guard = owner.body.statements[0]
  if (
    !guard ||
    !ts.isIfStatement(guard) ||
    !ts.isThrowStatement(guard.thenStatement) ||
    syntax(guard.expression) !== "url !== endpoint || (options.method !== 'POST' && options.method !== 'DELETE')"
  )
    return false
  const options = optionsOf(init)
  return (
    literal(initializer(target, resolve)) === '/api/visits' &&
    options?.size === 8 &&
    syntax(options.get('method')) === 'options.method' &&
    syntax(options.get('headers')) === 'headers' &&
    literal(options.get('mode')) === 'same-origin' &&
    literal(options.get('credentials')) === 'same-origin' &&
    literal(options.get('redirect')) === 'error' &&
    syntax(options.get('keepalive')) === 'true' &&
    literal(options.get('referrerPolicy')) === 'origin'
  )
}
