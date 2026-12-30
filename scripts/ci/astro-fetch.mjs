import { parseComponent } from './astro-source.ts'
import ts from 'typescript'

/**
 * Keep offsets aligned with the original component, including expressions embedded in markup.
 * @param {string} file
 * @param {string} source
 * @param {ReturnType<typeof import('./outbound-fetch-ast.mjs').createAudit>} audit
 */
export function scanRuntimeFile(file, source, { scan, issues }) {
  if (!file.endsWith('.astro')) {
    scan(ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true))

    return issues
  }

  let template

  try {
    template = parseComponent(source)
  } catch {
    return [file + ' cannot be parsed for the outbound fetch audit']
  }

  /** @param {{ type: string, start: number, end: number }} node @param {unknown} parents @param {{ skipChildren: () => void }} context */
  function inspect({ type, start, end }, parents, context) {
    const program = type === 'Program'

    if (!program && type !== 'JSXExpressionContainer' && type !== 'JSXSpreadAttribute') {
      return
    }

    const code = program ? source.slice(start, end) : '[' + source.slice(start + 1, end - 1) + ']'
    const tree = ts.createSourceFile(program ? 'block.ts' : 'expression.tsx', code, ts.ScriptTarget.Latest, true)
    scan(tree, start)
    context.skipChildren()
  }

  template.walk(template.result.ast, inspect)

  return issues
}
