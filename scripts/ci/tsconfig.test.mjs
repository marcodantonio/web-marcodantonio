import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import ts from 'typescript'

const { name } = JSON.parse(readFileSync('package.json', 'utf8'))

function project(file) {
  const { config, error } = ts.readConfigFile(file, ts.sys.readFile)
  assert.equal(error, undefined, file)

  return config
}

test('the application and Worker share bundler and JSON resolution without sharing ambient types', () => {
  const base = project('tsconfig.base.json').compilerOptions
  assert.equal(base.isolatedModules, true)
  assert.equal(project('tsconfig.tooling.json').compilerOptions.isolatedModules, true)
  assert.equal(base.module, 'ESNext')
  assert.equal(base.resolveJsonModule, true)
  assert.equal(base.moduleResolution, 'bundler')
  assert.equal(base.types, undefined)
  assert.equal(base.lib, undefined)
  const app = project('tsconfig.json')
  assert.deepEqual(app.extends, ['astro/tsconfigs/strictest', './tsconfig.base.json'])
  assert.deepEqual(app.include, ['.astro/types.d.ts', 'src', 'src/pages/.well-known/*.ts', 'astro.config.ts'])
  assert.equal(app.compilerOptions.moduleDetection, 'force')
  assert.equal(app.compilerOptions.noUncheckedSideEffectImports, true)
  const worker = project('tsconfig.worker.json')
  assert.equal(worker.extends, './tsconfig.base.json')
  assert.equal(worker.compilerOptions.target, 'ESNext')
  assert.deepEqual(worker.compilerOptions.paths, app.compilerOptions.paths)
  assert.ok(worker.compilerOptions.types.includes('./.cloudflare/types/index.d.ts'))
  assert.ok(worker.include.includes('worker'))
  assert.ok(worker.include.includes('config/*.ts'))
  assert.equal(worker.compilerOptions.lib.includes('DOM'), name !== 'web')

  if (name === 'web') {
    assert.equal(worker.compilerOptions.erasableSyntaxOnly, true)
  }

  assert.equal(app.compilerOptions.jsx, undefined)
  assert.equal(app.compilerOptions.jsxImportSource, undefined)
  assert.deepEqual(app.compilerOptions.paths, { '@/*': ['./src/*'] })
})

test('browser and Worker test projects retain their separate source sets', () => {
  const unit = project('tsconfig.test.json')
  const browser = project('tsconfig.e2e.json')
  assert.equal(browser.extends, './tsconfig.base.json')
  assert.deepEqual(browser.compilerOptions.lib, ['ESNext', 'DOM', 'DOM.Iterable'])
  assert.equal(browser.compilerOptions.noUncheckedIndexedAccess, undefined)
  assert.equal(browser.compilerOptions.exactOptionalPropertyTypes, undefined)
  assert.equal(unit.extends, './tsconfig.worker.json')
  assert.ok(unit.include.includes('tests/**/*.ts'))
  assert.equal(
    unit.include.some((glob) => glob.endsWith('.tsx')),
    false
  )
  assert.equal(
    browser.include.some((glob) => glob.endsWith('.tsx')),
    false
  )
  assert.ok(unit.exclude.includes('tests/e2e/**'))
  assert.ok(browser.include.some((path) => path.includes('tests/e2e')))
  assert.ok(browser.include.includes('playwright.config.ts'))

  if (name === 'web' || name === 'portfolio') {
    assert.ok(unit.exclude.includes('tests/dom/**'))
    assert.ok(browser.include.includes('tests/dom'))
  }

  if (name === 'aircheck-saas') {
    const consent = 'tests/dom/mcp-oauth-consent.browser.test.ts'
    assert.ok(unit.files.includes(consent))
    assert.ok(browser.exclude.includes(consent))
    assert.ok(browser.include.some((path) => path.includes('tests/ui')))
  }

  if (name === 'ameliepetrillo') {
    assert.equal(project('tsconfig.node.json').compilerOptions.composite, true)
    assert.ok(unit.include.includes('src/**/*.json'))
  }
})
