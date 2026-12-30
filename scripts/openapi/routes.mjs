import { registrations } from './native-registrations.mjs'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { CROWD_PATH } from '../../src/features/explore/lib/steps.ts'
import { indexApiCatalog } from '../ci/validate-api-catalog.mjs'

function routePath(name, file) {
  if (ts.isStringLiteralLike(name)) {
    return name.text
  }

  assert.ok(ts.isIdentifier(name) && name.text === 'CROWD_PATH', 'Dynamic Worker path')
  const imported = file.statements.some((node) => {
    if (!ts.isImportDeclaration(node) || node.moduleSpecifier.text !== '@/features/explore/lib/steps') {
      return false
    }

    const names = node.importClause?.namedBindings

    return (
      names &&
      ts.isNamedImports(names) &&
      names.elements.some((item) => !item.propertyName && item.name.text === 'CROWD_PATH')
    )
  })
  assert.ok(imported, 'Unresolved crowd route')

  return CROWD_PATH
}

/** Read the route chain before evaluating the public discovery subset. */
export function readWorkerRoutes(source) {
  const file = ts.createSourceFile('api.ts', source, ts.ScriptTarget.Latest, true)
  assert.equal(file.parseDiagnostics.length, 0, 'Invalid Worker source')
  const factories = file.statements.filter(
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === 'createDispatch'
  )
  assert.equal(factories.length, 1, 'Expected one dispatch factory')
  const statements = factories[0].body?.statements
  assert.ok(statements?.length === 2, 'Unexpected Worker dispatch')
  const [declaration, result] = statements
  assert.ok(
    ts.isVariableStatement(declaration) &&
      declaration.declarationList.flags & ts.NodeFlags.Const &&
      declaration.declarationList.declarations.length === 1,
    'Expected a constant router'
  )
  const variable = declaration.declarationList.declarations[0]
  assert.ok(
    variable.name.getText() === 'routes' &&
      variable.initializer &&
      ts.isReturnStatement(result) &&
      result.expression &&
      ts.isCallExpression(result.expression) &&
      result.expression.expression.getText() === 'routes.handler',
    'Inactive Worker registrations'
  )
  const routes = registrations(variable.initializer, {
    guard: 'siteGuard(cache)',
    resolvePath: (node) => routePath(node, file),
  })
  const entries = []
  for (const [path, methods] of routes) {
    for (const method of methods.keys()) entries.push({ method: method.toLowerCase(), path })
  }
  return indexApiCatalog(entries)
}
