import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'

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
  // The Worker types change the DOM signatures, so the browser projects leave them out.
  for (const file of ['tsconfig.json', 'tsconfig.e2e.json']) {
    assert.deepEqual(project(file).compilerOptions.types, ['node', 'vite/client', 'astro/client'], file)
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
  assert.ok(browser.include.includes('playwright.config.ts'))

  for (const folder of ['dom', 'ui', 'e2e']) {
    assert.ok(unit.exclude.includes(`tests/${folder}/**`), folder)
    assert.ok(browser.include.includes(`tests/${folder}`), folder)
  }
})
