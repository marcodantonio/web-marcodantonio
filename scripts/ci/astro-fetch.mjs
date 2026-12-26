import astro from 'eslint-plugin-astro'
import ts from 'typescript'

// Astro exposes frontmatter and browser scripts as programs. Wrap expressions and spreads at their original offsets.
const parseTemplate = astro.configs.base
  .map(({ languageOptions }) => {
    const parser = languageOptions?.parser

    return parser && typeof parser === 'object' && 'parseTemplate' in parser ? parser.parseTemplate : undefined
  })
  .find((value) => typeof value === 'function')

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

  if (typeof parseTemplate !== 'function') {
    throw new Error('Astro template parser unavailable')
  }

  let template

  try {
    template = parseTemplate(source)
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
