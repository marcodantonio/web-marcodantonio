import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { ESLint } from 'eslint'
import ts from 'typescript'

test('typed lint and import resolution use the same projects', async () => {
  const eslint = new ESLint()

  for (const file of [
    'worker/index.ts',
    'src/index.ts',
    'playwright.config.ts',
    'config/local-chrome.ts',
    'config/browser-project.ts',
    'tests/dom/toast-host.browser.test.ts',
    'tests/e2e/axe.ts',
    'tests/api.test.ts',
  ]) {
    const config = await eslint.calculateConfigForFile(file)
    const project = config.languageOptions.parserOptions.project
    assert.ok(project, file)
    assert.deepEqual(config.settings['import-x/resolver'].typescript.project, project, file)
    assert.equal(config.rules['@typescript-eslint/no-floating-promises'][0], 2, file)
    assert.equal(config.rules['import-x/no-unresolved'][0], 2, file)
  }
})

test('bundled projects inherit the same resolution and strict checks', () => {
  const base = ts.readConfigFile('tsconfig.base.json', ts.sys.readFile).config.compilerOptions
  assert.equal(base.moduleResolution, 'bundler')
  assert.equal(base.forceConsistentCasingInFileNames, true)

  for (const file of ['tsconfig.json', 'tsconfig.node.json', 'tsconfig.worker.json'].filter(existsSync)) {
    const { options, errors } = ts.getParsedCommandLineOfConfigFile(
      file,
      {},
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: (error) => assert.fail(error.messageText),
      }
    )
    assert.deepEqual(errors, [], file)
    assert.equal(options.moduleResolution, ts.ModuleResolutionKind.Bundler, file)

    for (const key of [
      'strict',
      'noEmit',
      'noUncheckedIndexedAccess',
      'exactOptionalPropertyTypes',
      'noImplicitOverride',
      'noUnusedLocals',
      'noUnusedParameters',
      'noImplicitReturns',
      'noFallthroughCasesInSwitch',
      'forceConsistentCasingInFileNames',
    ]) {
      assert.equal(options[key], true, file + ' ' + key)
    }
  }
})
