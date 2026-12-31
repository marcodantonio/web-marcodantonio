import assert from 'node:assert/strict'
import ts from 'typescript'

const verbs = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'all'])

/** The handler inside the adapter that passes the request, the bindings and the URL. */
function fetchTarget(handler) {
  const wrapped =
    ts.isCallExpression(handler) && handler.expression.getText() === 'fetchHandler' && handler.arguments.length === 1

  return wrapped ? handler.arguments[0] : handler
}

/** Inspect the same fluent chain the Worker dispatches. Never evaluate project code. */
export function registrations(expression, { resolvePath, guards = [] }) {
  const calls = []
  let current = expression
  // The answers for a missing route and for a failure close the chain. They register no path.
  for (const name of ['onError', 'notFound']) {
    if (ts.isCallExpression(current) && current.expression.name?.text === name) {
      assert.equal(current.arguments.length, 1, 'Expected one handler for ' + name)
      current = current.expression.expression
    }
  }
  while (ts.isCallExpression(current)) {
    const member = current.expression
    assert.ok(
      ts.isPropertyAccessExpression(member) && !member.questionDotToken && !current.questionDotToken,
      'Dynamic Worker registration'
    )
    assert.equal(current.arguments.length, 2, 'Expected one path and one handler')
    const [path, handler] = current.arguments
    assert.ok(!ts.isSpreadElement(path) && !ts.isSpreadElement(handler), 'Dynamic Worker arguments')
    calls.push({ method: member.name.text, path, handler: fetchTarget(handler) })
    current = member.expression
  }
  assert.ok(
    ts.isNewExpression(current) &&
      ts.isIdentifier(current.expression) &&
      current.expression.text === 'NativeRouter' &&
      current.arguments?.length === 0,
    'Expected a native Worker router'
  )
  const rows = new Map()
  const ordered = calls.reverse()
  for (const guard of guards) {
    const first = ordered.shift()
    assert.ok(
      first?.method === 'use' &&
        ts.isStringLiteral(first.path) &&
        first.path.text === '*' &&
        first.handler.getText() === guard,
      'Unexpected Worker guard'
    )
  }
  for (const { method, path, handler } of ordered) {
    assert.ok(verbs.has(method), 'Unknown Worker registration ' + method)
    const name = resolvePath(path)
    assert.ok(name.startsWith('/'), 'Worker paths must be rooted')
    const methods = rows.get(name) ?? new Map()
    const verb = method.toUpperCase()
    assert.ok(!methods.has(verb), 'Duplicate Worker method ' + verb + ' ' + name)
    methods.set(verb, handler)
    rows.set(name, methods)
  }
  assert.ok(rows.size, 'Missing Worker routes')
  return rows
}
