import assert from 'node:assert/strict'
import ts from 'typescript'
import { CROWD_PATH } from '../../src/features/explore/lib/steps.ts'
import { indexApiCatalog } from '../ci/validate-api-catalog.mjs'

function routePath(name, file) {
  if (ts.isStringLiteralLike(name)) {
    return name.text
  }

  assert.ok(
    ts.isComputedPropertyName(name) && ts.isIdentifier(name.expression) && name.expression.text === 'CROWD_PATH',
    'Dynamic Worker path'
  )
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

/** Read the explicit method table, including the upgrade handshake. HEAD fallback is implicit. */
export function readWorkerRoutes(source) {
  const file = ts.createSourceFile('worker/api.ts', source, ts.ScriptTarget.Latest)
  const tables = file.statements
    .filter(ts.isVariableStatement)
    .filter((node) => node.declarationList.flags & ts.NodeFlags.Const)
    .flatMap((node) => [...node.declarationList.declarations])
    .filter(({ name }) => ts.isIdentifier(name) && name.text === 'ROUTES')
  const table = tables[0]?.initializer
  assert.ok(tables.length === 1 && table && ts.isObjectLiteralExpression(table), 'Expected one Worker route table')
  const paths = new Set()
  const entries = []

  for (const entry of table.properties) {
    assert.ok(ts.isPropertyAssignment(entry), 'Dynamic Worker registration')
    const path = routePath(entry.name, file)
    assert.ok(!paths.has(path), 'Duplicate Worker path ' + path)
    paths.add(path)
    const methods = entry.initializer
    assert.ok(ts.isObjectLiteralExpression(methods) && methods.properties.length, 'Expected a method table for ' + path)

    for (const item of methods.properties) {
      assert.ok(
        ts.isPropertyAssignment(item) && (ts.isIdentifier(item.name) || ts.isStringLiteralLike(item.name)),
        'Dynamic Worker method'
      )
      assert.equal(item.name.text, item.name.text.toUpperCase(), 'Worker method must be uppercase')
      entries.push({ method: item.name.text.toLowerCase(), path })
    }
  }

  return indexApiCatalog(entries)
}
