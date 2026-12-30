import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseReport, reconcile } from './check-unused-imports.mjs'

const file = 'src/pages/example.astro'
const finding = (line, name) => ({ file, line, name, unused: name })
const check = (source, imports) => reconcile(imports, (eslint) => eslint.lintText(source, { filePath: file }))

test('checks every binding including aliases, types, frontmatter and template components', async () => {
  const source = `---
import Card from './Card.astro'
import {
  label as title,
  type Options
} from './labels'
import '../styles/document-reset.css'
const heading: Options = title()
---
<Card heading={heading} />`
  const result = await check(source, [
    finding(2, './Card.astro'),
    finding(3, './labels'),
    finding(7, '../styles/document-reset.css'),
  ])
  assert.deepEqual(result, { used: 2, bindings: 3, css: 1, problems: [] })
})

test('resolves existing CSS inside the source alias while rejecting absent or escaping paths', async () => {
  const names = ['@/styles/document-reset.css', '@/styles/not-a-sheet.css', '@/../src/styles/document-reset.css']
  const source = ['---', ...names.map((name) => "import '" + name + "'"), '---', '<p />'].join('\n')
  const result = await check(
    source,
    names.map((name, index) => finding(index + 2, name))
  )
  assert.equal(result.css, 1)
  assert.equal(result.problems.filter((problem) => problem.includes('unverified import')).length, 2)
})

test('one unused binding keeps the whole finding open despite comments and shadowing', async () => {
  const source = `---
import { label, unused as hidden } from './labels'
// hidden
const show = (hidden: string) => hidden
---
<p>{show(label)}</p>`
  const result = await check(source, [finding(2, './labels')])
  assert.equal(result.used, 0)
  assert.match(result.problems.join('\n'), /no-unused-vars.*hidden/)
  assert.match(result.problems.join('\n'), /example\.astro:2.*\.\/labels/)
})

test('ESLint catches unused imports even if TokenSave missed them', async () => {
  const result = await check("---\nimport type { Lost } from './types'\n---\n<p />", [])
  assert.match(result.problems.join('\n'), /no-unused-vars.*Lost/)
})

test('preserves symbol-specific findings and never reuses a match', async () => {
  const source = "---\nimport Card from './Card.astro'\n---\n<Card />"
  const entry = finding(2, './Card.astro')
  const duplicate = await check(source, [entry, entry])
  assert.equal(duplicate.used, 1)
  assert.equal(duplicate.problems.length, 1)
  const specific = await check(source, [{ ...entry, unused: 'Card' }])
  assert.equal(specific.used, 0)
  assert.match(specific.problems.join('\n'), /unverified import.*Card/)
})

test('keeps stale, non-Astro and unknown side-effect findings visible', async () => {
  const source = `---
import Card from './Card.astro'
import './bootstrap'
import './missing.css'
---
<Card />`
  const result = await check(source, [
    finding(8, './Card.astro'),
    finding(2, './Other.astro'),
    { ...finding(2, './Card.astro'), file: 'src/other.ts' },
    finding(3, './bootstrap'),
    finding(4, './missing.css'),
  ])
  assert.equal(result.problems.length, 5)
  assert.equal(result.css, 0)
})

test('requires a complete TokenSave CLI response, even when there are no findings', () => {
  const report = { unused_import_count: 1, imports: [finding(2, './Card.astro')] }
  const wrap = (value) => JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(value) }] })
  assert.deepEqual(parseReport(wrap(report)), report.imports)
  assert.deepEqual(parseReport(wrap({ unused_import_count: 0, imports: [] })), [])
  assert.throws(() => parseReport(wrap({ ...report, truncated: true })))
  assert.throws(() => parseReport(wrap({ ...report, unused_import_count: 2 })))
  assert.throws(() => parseReport(wrap({ ...report, imports: [{}] })))
  assert.throws(() => parseReport('{"isError":true}'))
})
