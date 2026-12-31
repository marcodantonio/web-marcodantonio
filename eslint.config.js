import js from '@eslint/js'
import astro from 'eslint-plugin-astro'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import ts from 'typescript-eslint'
import { importChecks, importProject } from './scripts/ci/import-rules.mjs'

/** Lint each file with the TypeScript project that also checks it. */
function typedProject(files, project) {
  return {
    ...importProject(files, project),
    languageOptions: { parserOptions: { project, tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  }
}

export default defineConfig(
  {
    ignores: [
      '.astro',
      '.claude',
      '.cloudflare',
      '.playwright',
      '.superpowers',
      '.wrangler',
      'build',
      'coverage',
      'dist',
      'docs/archive',
      'worker/lib/openapi-catalog.ts',
    ],
  },
  js.configs.recommended,
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  importChecks(),
  ts.configs.recommended,
  astro.configs.recommended,
  astro.configs['flat/jsx-a11y-recommended'],
  typedProject(['worker/**/*.ts', '*.config.ts', 'config/*.ts'], './tsconfig.worker.json'),
  {
    ...typedProject(['src/**/*.ts', 'astro.config.ts'], './tsconfig.json'),
    // Astro checks inline scripts as virtual files outside the TypeScript project.
    ignores: ['**/*.astro/*.ts'],
  },
  typedProject(['tests/**/*.ts'], './tsconfig.test.json'),
  typedProject(['tests/{dom,e2e,ui}/**/*.ts', 'tests/*.d.ts', 'playwright.config.ts'], './tsconfig.e2e.json'),
  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  { files: ['worker/**/*.ts'], rules: { 'no-console': 'error' } }
)
