import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import process from 'node:process'
import ts from 'typescript'

/** @typedef {(node: ts.Node) => ts.Declaration | undefined} Resolve */
/** @typedef {{ file: string, key: string, call: ts.CallExpression, owner: ts.SignatureDeclaration, resolve: Resolve, embedded: boolean }} FetchCall */

// Compare just the selected expressions, independent of comments and indentation.
const printer = ts.createPrinter({ removeComments: true })

/** @param {ts.Node | undefined} node */
export function syntax(node) {
  return node && printer.printNode(ts.EmitHint.Unspecified, node, node.getSourceFile())
}

/** @param {ts.Node | undefined} node */
export function literal(node) {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined
}

/** @param {ts.Node | undefined} node @param {Resolve} resolve */
export function initializer(node, resolve) {
  const declaration = node && ts.isIdentifier(node) && resolve(node)

  if (declaration && ts.isVariableDeclaration(declaration) && declaration.parent.flags & ts.NodeFlags.Const) {
    return declaration.initializer
  }

  return undefined
}

/** @param {ts.SignatureDeclaration} owner */
export function ownerName(owner) {
  const parent = owner.parent

  return (
    owner.name?.getText() ??
    (ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent) ? parent.name.getText() : undefined)
  )
}

/** @param {ts.Node | undefined} node @param {Resolve} resolve @param {string} name @param {number} index */
export function parameter(node, resolve, name, index) {
  const declaration = node && ts.isIdentifier(node) && resolve(node)

  if (
    !declaration ||
    !ts.isParameter(declaration) ||
    !ts.isFunctionLike(declaration.parent) ||
    ownerName(declaration.parent) !== name ||
    declaration.parent.parameters[index] !== declaration
  ) {
    return false
  }

  /** @param {ts.Node} child @returns {boolean | undefined} */
  function writes(child) {
    if (
      ts.isBinaryExpression(child) &&
      child.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      child.operatorToken.kind <= ts.SyntaxKind.LastAssignment &&
      resolve(child.left) === declaration
    ) {
      return true
    }

    return ts.forEachChild(child, writes)
  }

  return !writes(declaration.parent)
}

// Only the named boundary may spread its own options, before all enforced properties.
/** @param {ts.Expression | undefined} init @param {string} [spread] */
export function optionsOf(init, spread) {
  if (!init || !ts.isObjectLiteralExpression(init)) {
    return undefined
  }

  const [first] = init.properties

  if (spread && (!first || !ts.isSpreadAssignment(first) || syntax(first.expression) !== spread)) {
    return undefined
  }

  /** @type {Map<string, ts.Expression>} */
  const options = new Map()

  for (const property of init.properties.slice(spread ? 1 : 0)) {
    if (!ts.isPropertyAssignment(property) && !ts.isShorthandPropertyAssignment(property)) {
      return undefined
    }

    const key = ts.isIdentifier(property.name) ? property.name.text : literal(property.name)

    if (!key || key === '__proto__' || options.has(key)) {
      return undefined
    }

    options.set(key, ts.isPropertyAssignment(property) ? property.initializer : property.name)
  }

  return options
}

// Resolve lexical bindings on demand, without reading imports or ambient declarations.
/** @param {ts.SourceFile} tree */
function bind(tree) {
  const options = { noLib: true, noResolve: true, allowJs: true, types: [] }

  const host = ts.createCompilerHost(options)
  host.getSourceFile = (name) => (name === tree.fileName ? tree : undefined)

  return ts.createProgram([tree.fileName], options, host).getTypeChecker()
}

/** @param {ts.Expression | undefined} expression @param {Resolve} resolve @param {Set<ts.Node>} [seen] @returns {boolean} */
function globalObject(expression, resolve, seen = new Set()) {
  if (!expression || seen.has(expression)) {
    return false
  }

  if (
    ts.isParenthesizedExpression(expression) ||
    ts.isAsExpression(expression) ||
    ts.isTypeAssertionExpression(expression) ||
    ts.isNonNullExpression(expression) ||
    ts.isSatisfiesExpression(expression)
  ) {
    return globalObject(expression.expression, resolve, seen)
  }

  if (!ts.isIdentifier(expression)) {
    return false
  }

  if (['globalThis', 'window', 'self'].includes(expression.text)) {
    return true
  }

  seen.add(expression)

  return globalObject(initializer(expression, resolve), resolve, seen)
}

// Audit references, not just calls. An alias, destructuring or a callback can escape the boundary.
/** @param {ts.Node} node @param {Resolve} resolve */
function fetchReference(node, resolve) {
  const parent = node.parent

  if (ts.isPropertyAccessExpression(node)) {
    return node.name.text === 'fetch'
  }

  if (ts.isElementAccessExpression(node)) {
    const key = literal(node.argumentExpression)

    return key === 'fetch' || (key === undefined && globalObject(node.expression, resolve))
  }

  if (
    ts.isCallExpression(node) &&
    ts.isPropertyAccessExpression(node.expression) &&
    node.expression.name.text === 'get' &&
    syntax(node.expression.expression) === 'Reflect'
  ) {
    const [target, name] = node.arguments
    const key = literal(name)

    return (key === 'fetch' || key === undefined) && globalObject(target, resolve)
  }

  if (ts.isBindingElement(node)) {
    const name = node.propertyName ?? node.name
    const key = ts.isComputedPropertyName(name) ? literal(name.expression) : (literal(name) ?? name.getText())

    return (
      key === 'fetch' ||
      (key === undefined && ts.isVariableDeclaration(parent.parent) && globalObject(parent.parent.initializer, resolve))
    )
  }

  if (ts.isPropertyAssignment(node) && ts.isBinaryExpression(parent.parent) && parent.parent.left === parent) {
    const key = ts.isComputedPropertyName(node.name)
      ? literal(node.name.expression)
      : (literal(node.name) ?? node.name.getText())

    return key === 'fetch' || (key === undefined && globalObject(parent.parent.right, resolve))
  }

  if (!ts.isIdentifier(node) || node.text !== 'fetch') {
    return false
  }

  if (ts.isBindingElement(parent) && parent.initializer !== node) {
    return false
  }

  if (ts.isShorthandPropertyAssignment(parent) || ts.isExportSpecifier(parent)) {
    return true
  }

  return !('name' in parent && parent.name === node)
}

/**
 * Each source owns one inventory across all its executable blocks. Diagnostics never contain request data.
 * @param {string} file
 * @param {string} source
 * @param {(request: FetchCall) => boolean} approved
 * @param {string} advice
 * @param {number} inboxPort
 */
export function createAudit(file, source, approved, advice, inboxPort) {
  /** @type {string[]} */
  const issues = []
  const seen = new Set()

  /** @param {number} offset @param {string} [message] */
  function report(offset, message = 'uses direct fetch; ' + advice) {
    const lines = source.slice(0, offset).split(/\r\n|[\r\n\u2028\u2029]/u)
    issues.push(`${file}:${lines.length}:${lines[lines.length - 1].length + 1} ${message}`)
  }

  /**
   * @param {ts.SourceFile} tree
   * @param {number} [offset]
   * @param {(node: ts.Node, owner: ts.SignatureDeclaration | undefined, resolve: Resolve) => void} [inspect]
   */
  function scan(tree, offset = 0, inspect) {
    /** @type {ts.TypeChecker | undefined} */
    let checker

    /** @type {Resolve} */
    const resolve = (node) => {
      checker ??= bind(tree)
      const symbol = ts.isShorthandPropertyAssignment(node.parent)
        ? checker.getShorthandAssignmentValueSymbol(node.parent)
        : checker.getSymbolAtLocation(node)

      return symbol?.declarations?.[0]
    }

    /** @param {ts.Node} node @param {ts.SignatureDeclaration} [owner] */
    function visit(node, owner) {
      if (ts.isTypeNode(node)) {
        return
      }

      if (ts.isFunctionLike(node) && (!owner || ownerName(node))) {
        owner = node
      }

      inspect?.(node, owner, resolve)

      if (fetchReference(node, resolve)) {
        const parent = node.parent
        const call = ts.isCallExpression(parent) && parent.expression === node ? parent : undefined
        const key = file + ':' + (owner && ownerName(owner))
        const id =
          call && ts.isPropertyAccessExpression(node)
            ? key + ':' + syntax(node) + ':' + (literal(call.arguments[0]) ?? syntax(call.arguments[0]))
            : key

        if (
          !owner ||
          !call ||
          call.questionDotToken ||
          seen.has(id) ||
          !(key === 'worker/modules/mail-contract.ts:capture'
            ? approvedLocalInbox(call, resolve, inboxPort)
            : key === 'src/lib/browser-refresh.ts:requestRefresh'
              ? approvedRefresh(call)
              : approved({ file, key, call, owner, resolve, embedded: tree.fileName !== file }))
        ) {
          report(offset + node.getStart())
        } else {
          seen.add(id)
        }
      }

      ts.forEachChild(node, (child) => visit(child, owner))
    }

    ts.forEachChild(tree, (child) => visit(child))
  }

  if (file === inboxSite && !approvedInboxSite(source, inboxPort)) {
    report(0, 'requires the fixed loopback inbox URL for this site')
  }

  return { scan, report, issues }
}

/**
 * Anchor the inventory to the checkout, including when invoked from another directory.
 * @param {(file: string, source: string) => string[]} check
 * @param {string[]} [required]
 */
export function auditWorkspace(check, required = []) {
  const root = join(import.meta.dirname, '../..')

  for (const file of required) {
    if (!existsSync(join(root, file))) {
      throw new Error('Missing outbound asset: ' + file)
    }
  }

  runAudit(root, check, 'Verified browser and Worker fetch transports.')
}

/** @param {string} root @param {(file: string, source: string) => string[]} check @param {string} success */
export function runAudit(root, check, success) {
  for (const directory of ['src', 'worker', 'public']) {
    for (const entry of readdirSync(join(root, directory), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.(?:[cm]?[jt]sx?|astro)$/u.test(entry.name)) {
        continue
      }

      const path = join(entry.parentPath, entry.name)
      const file = relative(root, path).replaceAll('\\', '/')

      for (const issue of check(file, readFileSync(path, 'utf8'))) {
        console.error('::error::' + issue)
        process.exitCode = 1
      }
    }
  }

  if (!process.exitCode) {
    console.log(success)
  }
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

const inboxSite = 'worker/lib/inbox-site.ts'

/** @param {string} source @param {number} port */
function approvedInboxSite(source, port) {
  const tree = ts.createSourceFile(inboxSite, source, ts.ScriptTarget.Latest, true)
  const remaining = new Set(['inboxTitle', 'inboxUrl'])

  for (const statement of tree.statements) {
    if (
      !ts.isVariableStatement(statement) ||
      !(statement.declarationList.flags & ts.NodeFlags.Const) ||
      !statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      return false
    }

    for (const item of statement.declarationList.declarations) {
      if (
        !ts.isIdentifier(item.name) ||
        !remaining.delete(item.name.text) ||
        !item.initializer ||
        !ts.isStringLiteral(item.initializer)
      ) {
        return false
      }

      const value = item.initializer.text

      if (item.name.text === 'inboxUrl' ? value !== `http://127.0.0.1:${port}/send-email` : !value.trim()) {
        return false
      }
    }
  }

  return remaining.size === 0
}

/** @param {ts.CallExpression} call @param {Resolve} resolve @param {number} port */
function approvedLocalInbox(call, resolve, port) {
  const [target, init] = call.arguments
  const options = optionsOf(init)
  const signal = options?.get('signal')

  return (
    ts.isIdentifier(call.expression) &&
    call.arguments.length === 2 &&
    importedFrom(target, resolve, 'inboxUrl', '../lib/inbox-site.ts') &&
    options?.size === 5 &&
    options.has('headers') &&
    literal(options.get('method')) === 'POST' &&
    literal(options.get('redirect')) === 'manual' &&
    signal &&
    ts.isCallExpression(signal) &&
    syntax(signal) === 'AbortSignal.timeout(receiptTimeoutMs)' &&
    syntax(initializer(signal.arguments[0], resolve)) === '10000' &&
    syntax(options.get('body')) === 'JSON.stringify(letter)' &&
    approvedInboxSite(readFileSync(join(import.meta.dirname, '../..', inboxSite), 'utf8'), port)
  )
}

/** @param {ts.CallExpression} call */
function approvedRefresh(call) {
  const [target, init] = call.arguments
  const options = optionsOf(init)
  return (
    ts.isIdentifier(call.expression) &&
    call.arguments.length === 2 &&
    literal(target) === '/api/auth/refresh' &&
    options?.size === 6 &&
    literal(options.get('method')) === 'POST' &&
    literal(options.get('credentials')) === 'same-origin' &&
    literal(options.get('mode')) === 'same-origin' &&
    literal(options.get('redirect')) === 'error' &&
    syntax(options.get('headers')) === "{ 'X-CSRF-Token': csrf }" &&
    syntax(options.get('signal')) === 'AbortSignal.timeout(10000)'
  )
}
