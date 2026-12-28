import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { cwd } from 'node:process'
import { test } from 'node:test'
import { ESLint } from 'eslint'
import { resolveConfig } from 'prettier'
import ts from 'typescript'

test('Prettier resolves two spaces and the local framework plugins', async () => {
  const options = await resolveConfig('tests/e2e/axe.ts', { editorconfig: true })
  assert.deepEqual(options, {
    printWidth: 120,
    semi: false,
    singleQuote: true,
    trailingComma: 'es5',
    tabWidth: 2,
    useTabs: false,
    endOfLine: 'lf',
    plugins: existsSync('astro.config.ts') ? ['prettier-plugin-astro'] : [],
  })
})

test('worker and app compiler options inherit strict defaults', () => {
  const base = JSON.parse(readFileSync('tsconfig.base.json', 'utf8')).compilerOptions
  assert.equal(base.strict, true)
  assert.equal(base.noUncheckedIndexedAccess, true)
  assert.equal(base.exactOptionalPropertyTypes, true)
  assert.equal(base.noEmit, true)
  const projects = ['tsconfig.json', 'tsconfig.worker.json']
  const app = ts.readConfigFile(projects[0], ts.sys.readFile).config
  assert.ok(app.extends.includes('astro/tsconfigs/strictest'))

  if (existsSync('tsconfig.node.json')) {
    projects.push('tsconfig.node.json')
  }

  for (const file of projects) {
    const { config } = ts.readConfigFile(file, ts.sys.readFile)
    assert.ok([config.extends].flat().includes('./tsconfig.base.json'), file)

    for (const key of Object.keys(base)) {
      assert.ok(!Object.hasOwn(config.compilerOptions, key), key)
    }
  }
})

test('ESLint checks all files with no warnings and reserves extra heap only for AirCheck', () => {
  const { name, scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
  const eslint =
    name === 'aircheck-saas' ? 'node --max-old-space-size=8192 ./node_modules/eslint/bin/eslint.js' : 'eslint'
  assert.equal(scripts['lint:code'], eslint + ' . --max-warnings 0')
})

test('typed ESLint rules cover workers, Playwright and Axe', async () => {
  const eslint = new ESLint()

  for (const file of ['worker/index.ts', 'playwright.config.ts', 'tests/e2e/axe.ts']) {
    const config = await eslint.calculateConfigForFile(file)
    assert.equal(config.rules['@typescript-eslint/no-floating-promises'][0], 2)
    assert.equal(config.rules['import-x/no-unresolved'][0], 2)
    assert.ok(config.languageOptions.parserOptions.project)
    assert.equal(config.languageOptions.parserOptions.tsconfigRootDir, cwd())
  }
})

test('framework presets cover the relevant templates', async () => {
  const eslint = new ESLint()
  const { devDependencies } = JSON.parse(readFileSync('package.json', 'utf8'))

  if (devDependencies['eslint-plugin-react']) {
    const config = await eslint.calculateConfigForFile('src/component.tsx')
    assert.equal(config.rules['react-hooks/rules-of-hooks'][0], 2)
    assert.equal(config.rules['jsx-a11y/alt-text'][0], 2)
  }

  if (devDependencies['eslint-plugin-astro']) {
    const config = await eslint.calculateConfigForFile('src/pages/index.astro')
    assert.equal(config.rules['astro/jsx-a11y/alt-text'][0], 2)
  }
})
