#!/usr/bin/env node
import { ESLint } from 'eslint'
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import process from 'node:process'

/** Read the complete JSON response from TokenSave CLI, before MCP display truncation. */
export function parseReport(stdout) {
  const { content, isError } = JSON.parse(stdout)

  if (isError || content?.length !== 1 || content[0].type !== 'text') {
    throw new Error('Expected a TokenSave unused_imports response')
  }

  const report = JSON.parse(content[0].text)
  const { imports, unused_import_count: count } = report

  if (report.truncated || report.omitted || !Array.isArray(imports) || imports.length !== count) {
    throw new Error('Incomplete TokenSave unused_imports report')
  }

  for (const { file, line, name, unused } of imports) {
    const valid = [file, name, unused].every((value) => typeof value === 'string' && value.length > 0)

    if (!valid || !Number.isInteger(line) || line < 1) {
      throw new Error('Invalid TokenSave import location or identifier')
    }
  }

  return imports
}

const site = (file, line, name) => JSON.stringify([file, line, name])

// Count reads of the actual bindings. A bare local stylesheet has no bindings to read.
function verifiedBindings({ sourceCode, filename }, node) {
  const name = node.source.value

  if (!node.specifiers.length) {
    if (sourceCode.getTokenBefore(node.source)?.value !== 'import' || !name.endsWith('.css')) return null
    const source = resolve('src')
    const alias = name.startsWith('@/')
    if (!alias && !/^\.{1,2}\//u.test(name)) return null
    if (alias && name.split('/').includes('..')) return null
    const path = alias ? resolve(source, name.slice(2)) : resolve(dirname(filename), name)
    if (!path.startsWith(source + sep)) return null
    const sheet = statSync(path, { throwIfNoEntry: false })

    return sheet?.isFile() ? 0 : null
  }

  const variables = sourceCode.getDeclaredVariables(node)

  if (variables.length !== node.specifiers.length) {
    return null
  }

  return variables.every((variable) => variable.references.some((ref) => ref.isRead())) ? variables.length : null
}

/** Match each finding once and keep every independent lint diagnostic. */
export async function reconcile(imports, lint = (eslint) => eslint.lintFiles('src/**/*.astro')) {
  const declarations = new Map()
  const collect = {
    create(context) {
      const file = relative(process.cwd(), context.filename).replaceAll('\\', '/')

      return {
        ImportDeclaration(node) {
          const key = site(file, node.loc.start.line, node.source.value)
          declarations.set(key, declarations.has(key) ? null : verifiedBindings(context, node))
        },
      }
    },
  }

  const eslint = new ESLint({
    allowInlineConfig: false,
    ignore: false,
    overrideConfig: {
      files: ['**/*.astro'],
      plugins: { audit: { rules: { collect } } },
      rules: { 'audit/collect': 'error' },
    },
  })
  const results = await lint(eslint)
  const problems = results.flatMap(({ filePath, messages }) =>
    messages.map(({ line, ruleId, message }) => `${relative(process.cwd(), filePath)}:${line} ${ruleId} ${message}`)
  )
  let used = 0
  let bindings = 0
  let css = 0

  for (const { file, line, name, unused } of imports) {
    // Only reconcile the module-path heuristic. Preserve symbol-specific and ambiguous reports.
    const key = site(file, line, name)
    const count = unused === name ? declarations.get(key) : null
    declarations.delete(key)

    if (count == null) {
      problems.push(`${file}:${line} unverified import ${name} (${unused})`)
    } else if (count === 0) {
      css++
    } else {
      used++
      bindings += count
    }
  }

  return { used, bindings, css, problems }
}

if (import.meta.main) {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
  const directory = relative(root, process.cwd()).replaceAll('\\', '/')
  const prefix = directory ? directory + '/' : ''
  const stdout = execFileSync(
    'tokensave',
    ['tool', 'unused_imports', '--json', '--args', JSON.stringify({ path: prefix + 'src' })],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      timeout: 30_000,
    }
  )
  const imports = parseReport(stdout).map((entry) => {
    if (!entry.file.startsWith(prefix + 'src/')) throw new Error('Unexpected TokenSave report scope')
    return { ...entry, file: entry.file.slice(prefix.length) }
  })
  const { used, bindings, css, problems } = await reconcile(imports)
  console.log(`TokenSave: ${imports.length} findings in ${new Set(imports.map((entry) => entry.file)).size} files`)
  console.log(
    `Astro: ${used} used imports (${bindings} bindings), ${css} CSS side effects, ${problems.length} problems`
  )

  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  }
}
