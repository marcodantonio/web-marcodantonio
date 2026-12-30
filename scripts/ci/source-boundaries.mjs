import { globSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import process from 'node:process'
import ts from 'typescript'

/** Parse Astro frontmatter separately from scripts sent to the browser. */
function scripts(file, source) {
  if (!file.endsWith('.astro')) {
    const server =
      file === 'src/actions/index.ts' || /(?:\.server\.[cm]?[jt]sx?$|^src\/(?:middleware\.|pages\/.*\.ts$))/u.test(file)

    return [{ code: source, server }]
  }

  const frontmatter = /^---\s*\r?\n([\s\S]*?)^---\s*$/mu.exec(source)
  const blocks = frontmatter ? [{ code: frontmatter[1], server: true }] : []

  for (const [, code] of source.matchAll(/<script\b(?![^>]*\/\s*>)[^>]*>([\s\S]*?)<\/script>/giu)) {
    blocks.push({ code, server: false })
  }

  return blocks
}

/** Resolve local imports, re-exports and lazy chunks without executing application code. */
function target(file, node) {
  let specifier

  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    const clause = node.importClause
    const bindings = clause?.namedBindings ?? node.exportClause
    const names = bindings?.elements

    if (
      clause?.isTypeOnly ||
      node.isTypeOnly ||
      (!clause?.name && names?.length && names.every((item) => item.isTypeOnly))
    ) {
      return undefined
    }

    specifier = node.moduleSpecifier
  } else if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
  ) {
    specifier = node.arguments[0]
  }

  if (!specifier || !ts.isStringLiteralLike(specifier)) {
    return undefined
  }

  const path = specifier.text.split(/[?#]/u)[0]

  if (path.startsWith('.')) {
    return posix.join(posix.dirname(file), path)
  }

  return posix.normalize(path.replace(/^@\//u, 'src/').replace(/^\/+/u, ''))
}

function unwrap(node) {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isSatisfiesExpression(node)
  ) {
    node = node.expression
  }

  return node
}

function member(node) {
  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text
  }

  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text
  }
}

function databaseCall(node) {
  if (!ts.isCallExpression(node)) {
    return false
  }

  const method = unwrap(node.expression)

  if (!/^(?:prepare|exec|batch|withSession)$/u.test(member(method) ?? '')) {
    return false
  }

  const receiver = unwrap(method.expression)
  const name = ts.isIdentifier(receiver) ? receiver.text : member(receiver)

  return /^(?:db|database|visits|aircheck_db)$/iu.test(name ?? '')
}

function privateBinding(node) {
  let name = member(node)
  let expression = node.expression

  if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
    const declaration = node.parent.parent
    const key = node.propertyName ?? node.name

    if (
      !ts.isVariableDeclaration(declaration) ||
      !declaration.initializer ||
      !(ts.isIdentifier(key) || ts.isStringLiteralLike(key))
    ) {
      return false
    }

    name = key.text
    expression = declaration.initializer
  }

  if (
    !name ||
    !/(?:^|_)(?:SECRET|SECRET_KEY|PRIVATE_KEY|ENCRYPTION_KEY(?:_B64)?|API_TOKEN|RELAY_TOKEN|MAIL_INBOX_TOKEN)$/u.test(
      name
    )
  ) {
    return false
  }

  const receiver = unwrap(expression)

  return ts.isIdentifier(receiver) ? receiver.text === 'env' : member(receiver) === 'env'
}

/** Check the shared UI boundary or data access policy in a single source file. */
export function inspectSource(file, source, scope) {
  const ui = file.startsWith('src/components/ui/')
  const violations = new Set()

  if (scope === 'ui' && !ui) {
    return []
  }

  for (const { code, server } of scripts(file, source)) {
    const tree = ts.createSourceFile(
      file,
      code,
      ts.ScriptTarget.Latest,
      true,
      /\.[jt]sx$/u.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    )

    function visit(node) {
      const path = target(file, node)
      const runtime =
        path === 'cloudflare:workers' ||
        path === 'astro:env/server' ||
        /^src\/actions(?:\/index(?:\.ts)?)?$/u.test(path ?? '') ||
        /\.server(?:\.[cm]?[jt]sx?)?$/u.test(path ?? '') ||
        (/^worker\//u.test(path ?? '') &&
          !/^worker\/modules\/(?:visit-source|visit-click|images\/image-variants\.constants|rental-requests\/rental-requests\.domain)(?:\.ts)?$/u.test(
            path ?? ''
          ))

      if (scope === 'ui' && (runtime || /^(?:src\/)?(?:features|screens|pages)\//u.test(path ?? ''))) {
        violations.add('shared UI imports ' + path)
      }

      if (scope === 'server' && !server && runtime) {
        violations.add('client code imports ' + path)
      }

      if (scope === 'server' && !server && privateBinding(node)) {
        violations.add('client code reads a private binding')
      }

      if (scope === 'server' && databaseCall(node)) {
        violations.add('direct database operation in presentation code')
      }

      ts.forEachChild(node, visit)
    }

    visit(tree)
  }

  return [...violations]
}

/** Keep site-specific restrictions in addition to the portable checks. */
export function checkSources(scope) {
  const files = globSync('src/**/*.{astro,ts,tsx,js,jsx,mjs,cjs,mts,cts}')
  const issues = []

  for (const file of files) {
    const path = file.replaceAll('\\', '/')

    if (file.endsWith('.d.ts') || (scope === 'ui' && !path.startsWith('src/components/ui/'))) {
      continue
    }

    for (const reason of inspectSource(path, readFileSync(file, 'utf8'), scope)) {
      issues.push(path + ' - ' + reason)
    }
  }

  if (issues.length) {
    throw new Error(issues.sort().join('\n'))
  }
}

if (import.meta.main) {
  const scope = process.argv[2]

  if (!['ui', 'server'].includes(scope)) {
    throw new Error('Expected ui or server')
  }

  checkSources(scope)
}
