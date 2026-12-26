import js from '@eslint/js'
import { dirname } from 'node:path'
import ts from 'typescript-eslint'
import { importChecks } from '../scripts/ci/import-rules.mjs'

/** @param {string[]} workerTests */
export function eslintBase(workerTests) {
  return [js.configs.recommended, ...importChecks(workerTests)]
}

/** Apply the recommended TypeScript rules to the scopes selected by the project. */
export const typescriptRecommended = ts.configs.recommended

/**
 * @param {string[]} files
 * @param {string | string[]} project
 */
export function typedProject(files, project) {
  return {
    files,
    languageOptions: { parserOptions: { project, tsconfigRootDir: dirname(import.meta.dirname) } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  }
}
