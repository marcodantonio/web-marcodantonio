import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import { dirname } from 'node:path'
import ts from 'typescript-eslint'
import { importChecks, importProject } from '../scripts/ci/import-rules.mjs'

/** Compose the shared checks with the framework and runtime scopes of this site. */
export function webConfig({ workerTests, ignores, typescriptFiles }, ...overrides) {
  return defineConfig(
    { ignores: ['.astro', '.cloudflare', '.playwright', 'dist', 'node_modules/**', 'coverage/**', ...ignores] },
    js.configs.recommended,
    { linterOptions: { reportUnusedDisableDirectives: 'error' } },
    importChecks(workerTests),
    typescriptFiles ? { files: typescriptFiles, extends: ts.configs.recommended } : ts.configs.recommended,
    ...overrides
  )
}

/**
 * @param {string[]} files
 * @param {string | string[]} project
 */
export function typedProject(files, project) {
  return {
    ...importProject(files, project),
    languageOptions: { parserOptions: { project, tsconfigRootDir: dirname(import.meta.dirname) } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  }
}
