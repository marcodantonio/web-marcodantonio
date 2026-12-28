import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ESLint } from 'eslint'

test('lint rejects missing CSS, unknown virtual modules and self-imports in TypeScript', async () => {
  const eslint = new ESLint()
  const filePath = 'astro.config.ts'
  const config = await eslint.calculateConfigForFile(filePath)

  for (const rule of [
    'no-unresolved',
    'no-self-import',
    'no-duplicates',
    'no-named-as-default',
    'no-named-as-default-member',
    'named',
    'namespace',
    'default',
    'export',
  ]) {
    assert.ok(config.rules['import-x/' + rule]?.[0] > 0, rule)
  }

  const source = [
    "import './missing-styles.css?url'",
    ...['cloudflare:missing', 'astro:missing'].map((specifier) => `import ${JSON.stringify(specifier)}`),
    "import './" + filePath + "'",
  ]
  const [result] = await eslint.lintText(source.join('\n'), { filePath })
  const errors = result.messages.filter(({ ruleId }) => ruleId === 'import-x/no-unresolved')
  assert.deepEqual(
    errors.map(({ line }) => line),
    [1, 2, 3]
  )
  assert.ok(result.messages.some(({ ruleId, line }) => ruleId === 'import-x/no-self-import' && line === 4))
})
