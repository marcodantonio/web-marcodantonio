import ts from 'typescript'
import { createAudit, importedFrom, literal, optionsOf, syntax } from './outbound-fetch-ast.mjs'

/** @typedef {import('./outbound-fetch-ast.mjs').Resolve} Resolve */

/** @param {ts.Statement} statement @param {string} name */
function constant(statement, name) {
  if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) {
    return
  }

  const [item, extra] = statement.declarationList.declarations

  return !extra && syntax(item.name) === name ? item.initializer : undefined
}

/** @param {ts.Statement} statement */
function approvedReturn(statement) {
  const request = ts.isReturnStatement(statement) && optionsOf(statement.expression)

  if (!request || request.size !== 2 || syntax(request.get('url')) !== 'url') {
    return false
  }

  const init = optionsOf(request.get('init'))

  if (!init || literal(init.get('method')) !== 'POST') {
    return false
  }

  const headers = optionsOf(init.get('headers'))

  return (
    init.size === 3 &&
    headers?.size === 1 &&
    literal(headers.get('Content-Type')) === 'application/json' &&
    syntax(init.get('body')) === 'JSON.stringify(fields)'
  )
}

/** Only the fixed JSON encoder can build a Siteverify request.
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
    builder.body.statements.length !== 2 ||
    builder.modifiers?.length !== 1 ||
    builder.modifiers[0].kind !== ts.SyntaxKind.ExportKeyword ||
    builder.parameters.map(syntax).join(', ') !== 'secret: string, response: string, context: ProofContext'
  ) {
    return false
  }

  const [fields, json] = builder.body.statements
  const values = optionsOf(constant(fields, 'fields'))
  return (
    values?.size === 4 &&
    syntax(values.get('secret')) === 'secret' &&
    syntax(values.get('response')) === 'response' &&
    syntax(values.get('remoteip')) === 'context.remoteip' &&
    syntax(values.get('idempotency_key')) === 'context.idempotency_key' &&
    approvedReturn(json)
  )
}

/** Require one immutable destructuring and forbid any other use of the mutable init object.
 * @param {ts.Expression} target
 * @param {ts.Expression | undefined} init
 * @param {Resolve} resolve
 */
function approvedSiteverifyRequest(target, init, resolve) {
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
  const path = './turnstile-request'

  if (
    !(declaration.parent.flags & ts.NodeFlags.Const) ||
    !call ||
    !ts.isCallExpression(call) ||
    call.questionDotToken ||
    !importedFrom(call.expression, resolve, 'siteverifyRequest', path) ||
    call.arguments.length !== 3 ||
    syntax(call.arguments[0]) !== 'secret' ||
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

  const fields = optionsOf(extra)
  return (
    fields?.size === 2 &&
    syntax(fields.get('remoteip')) === 'remoteIp' &&
    syntax(fields.get('idempotency_key')) === 'crypto.randomUUID()'
  )
}

/**
 * Verify the builder independently of the caller's site-specific transport allowlist.
 * @param {string} file
 * @param {string} source
 * @param {(offset: number, message: string) => void} report
 * @param {ts.SourceFile} [parsed]
 */
export function auditSiteverifyBuilder(file, source, report, parsed) {
  if (file !== 'worker/lib/turnstile-request.ts') {
    return
  }

  const tree = parsed ?? ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)

  if (!approvedSiteverifyBuilder(tree)) {
    report(0, 'requires the fixed Siteverify endpoint and JSON POST')
  }
}

/** @param {string} source */
export function auditSiteverifyTransport(source) {
  const file = 'worker/lib/turnstile-transport.ts'
  let found = false
  const audit = createAudit(
    file,
    source,
    ({ key, call, resolve }) => {
      const [target, init] = call.arguments
      if (
        found ||
        key !== file + ':verifyTurnstile' ||
        !ts.isIdentifier(call.expression) ||
        call.arguments.length !== 2 ||
        !init ||
        !ts.isObjectLiteralExpression(init)
      )
        return false
      const first = init.properties[0]
      const options = optionsOf(init, 'init')
      found =
        !!first &&
        ts.isSpreadAssignment(first) &&
        approvedSiteverifyRequest(target, first.expression, resolve) &&
        options?.size === 2 &&
        literal(options.get('redirect')) === 'error' &&
        syntax(options.get('signal')) === 'AbortSignal.timeout(10000)'
      return found
    },
    'use the fixed Siteverify transport',
    0
  )
  audit.scan(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true), 0)
  if (!found && !audit.issues.length) audit.report(0, 'missing bounded Siteverify call')
  return audit.issues
}
