import ts from 'typescript'
import { literal, optionsOf, syntax } from './outbound-fetch-ast.mjs'

/** @typedef {import('./outbound-fetch-ast.mjs').Resolve} Resolve */

/** @param {ts.Statement} statement @param {string} name */
function constant(statement, name) {
  if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) {
    return
  }

  const [item, extra] = statement.declarationList.declarations

  return !extra && syntax(item.name) === name ? item.initializer : undefined
}

/** @param {ts.Statement} statement @param {boolean} form */
function approvedReturn(statement, form) {
  const request = ts.isReturnStatement(statement) && optionsOf(statement.expression)

  if (!request || request.size !== 2 || syntax(request.get('url')) !== 'url') {
    return false
  }

  const init = optionsOf(request.get('init'))

  if (!init || literal(init.get('method')) !== 'POST') {
    return false
  }

  if (form) {
    return init.size === 2 && syntax(init.get('body')) === 'body'
  }

  const headers = optionsOf(init.get('headers'))

  return (
    init.size === 3 &&
    headers?.size === 1 &&
    literal(headers.get('Content-Type')) === 'application/json' &&
    syntax(init.get('body')) === 'JSON.stringify(fields)'
  )
}

/** Validate both executable branches independently of the caller's selected encoding.
 * @param {ts.SourceFile} tree
 */
export function approvedSiteverifyBuilder(tree) {
  const statements = tree.statements.filter((item) => !ts.isTypeAliasDeclaration(item))
  const [endpoint, builder] = statements

  if (
    statements.length !== 2 ||
    literal(constant(endpoint, 'url')) !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify' ||
    !ts.isFunctionDeclaration(builder) ||
    builder.name?.text !== 'siteverifyRequest' ||
    !builder.body ||
    builder.body.statements.length !== 3 ||
    builder.modifiers?.length !== 1 ||
    builder.modifiers[0].kind !== ts.SyntaxKind.ExportKeyword ||
    builder.parameters.map(syntax).join(', ') !== 'secret: string, response: string, format: SiteverifyFormat'
  ) {
    return false
  }

  const [branch, fields, json] = builder.body.statements

  if (
    !ts.isIfStatement(branch) ||
    branch.elseStatement ||
    syntax(branch.expression) !== "format === 'form'" ||
    !ts.isBlock(branch.thenStatement) ||
    branch.thenStatement.statements.length !== 4
  ) {
    return false
  }

  const [body, secret, token, form] = branch.thenStatement.statements
  const value = constant(fields, 'fields')

  return (
    syntax(constant(body, 'body')) === 'new FormData()' &&
    syntax(secret) === "body.append('secret', secret);" &&
    syntax(token) === "body.append('response', response);" &&
    approvedReturn(form, true) &&
    !!value &&
    ts.isConditionalExpression(value) &&
    syntax(value.condition) === "format === 'json'" &&
    syntax(value.whenTrue) === '{ secret, response }' &&
    syntax(value.whenFalse) ===
      '{ secret, response, remoteip: format.remoteip, idempotency_key: format.idempotency_key }' &&
    approvedReturn(json, false)
  )
}

/** @param {ts.Node} node @param {Resolve} resolve @param {string} name @param {string} module */
export function importedFrom(node, resolve, name, module) {
  const binding = resolve(node)

  return (
    ts.isIdentifier(node) &&
    node.text === name &&
    !!binding &&
    ts.isImportSpecifier(binding) &&
    !binding.propertyName &&
    !binding.isTypeOnly &&
    !binding.parent.parent.isTypeOnly &&
    literal(binding.parent.parent.parent.moduleSpecifier) === module
  )
}

/** Require one immutable destructuring and forbid any other use of the mutable init object.
 * @param {ts.Expression} target
 * @param {ts.Expression | undefined} init
 * @param {Resolve} resolve
 * @param {'form' | 'json' | 'extended'} format
 */
export function approvedSiteverifyRequest(target, init, resolve, format) {
  if (!target || !init || !ts.isIdentifier(target) || !ts.isIdentifier(init)) {
    return false
  }

  const url = resolve(target)
  const options = resolve(init)

  if (
    !url ||
    !options ||
    !ts.isBindingElement(url) ||
    !ts.isBindingElement(options) ||
    url.parent !== options.parent ||
    syntax(url.name) !== 'url' ||
    syntax(options.name) !== 'init' ||
    syntax(url.parent) !== '{ url, init }' ||
    !ts.isVariableDeclaration(url.parent.parent)
  ) {
    return false
  }

  const declaration = url.parent.parent
  const call = declaration.initializer
  const path = format === 'form' ? '../../lib/turnstile-request' : './turnstile-request'

  if (
    !(declaration.parent.flags & ts.NodeFlags.Const) ||
    !call ||
    !ts.isCallExpression(call) ||
    call.questionDotToken ||
    !importedFrom(call.expression, resolve, 'siteverifyRequest', path) ||
    call.arguments.length !== 3 ||
    syntax(call.arguments[0]) !== (format === 'form' ? 'config.secretKey' : 'secret') ||
    syntax(call.arguments[1]) !== 'token'
  ) {
    return false
  }

  /** @param {ts.Node} node @returns {boolean | undefined} */
  function otherUse(node) {
    if (ts.isIdentifier(node) && node !== init && node.parent !== options && resolve(node) === options) {
      return true
    }

    return ts.forEachChild(node, otherUse)
  }

  if (otherUse(declaration.getSourceFile())) {
    return false
  }

  const extra = call.arguments[2]

  if (format !== 'extended') {
    return literal(extra) === format
  }

  const fields = optionsOf(extra)

  return (
    fields?.size === 2 &&
    syntax(fields.get('remoteip')) === 'input.remoteIp' &&
    syntax(fields.get('idempotency_key')) === 'crypto.randomUUID()'
  )
}
