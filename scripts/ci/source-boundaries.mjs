import { globSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import process from 'node:process'
import ts from 'typescript'

/** Parse Astro frontmatter separately from scripts sent to the browser. */
function scripts(file, source) {
  if (!file.endsWith('.astro')) {
    const server =
      file === 'src/actions/index.ts' || /(?:\.server\.[jt]s[x]?$|^src\/(?:middleware\.|pages\/.*\.ts$))/u.test(file)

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

    // Route modules may forward just the framework's server entry points.
    if (
      file.endsWith('.route.tsx') &&
      ts.isExportDeclaration(node) &&
      names?.length &&
      names.every((item) => item.isTypeOnly || ['loader', 'action'].includes(item.name.text))
    ) {
      return undefined
    }

    specifier = node.moduleSpecifier
  } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
    specifier = node.arguments[0]
  }

  if (!specifier || !ts.isStringLiteralLike(specifier)) {
    return undefined
  }

  const path = specifier.text.split('?')[0]

  return path.startsWith('.') ? posix.join(posix.dirname(file), path) : path.replace(/^@\//u, 'src/')
}

function databaseCall(node) {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
    return false
  }

  const { expression, name } = node.expression

  return (
    /^(?:prepare|exec|batch|withSession)$/u.test(name.text) &&
    /(?:^|\.)(?:db|database|visits|aircheck_db)$/iu.test(expression.getText())
  )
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
      file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    )

    function visit(node) {
      const path = target(file, node)
      const runtime =
        path === 'cloudflare:workers' ||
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
  const files = globSync('src/**/*.{astro,ts,tsx,js,mjs}')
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
