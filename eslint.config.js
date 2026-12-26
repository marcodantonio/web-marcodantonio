import js from '@eslint/js'
import astro from 'eslint-plugin-astro'
import a11y from 'eslint-plugin-jsx-a11y'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import { version } from 'react'
import ts from 'typescript-eslint'
import { importChecks } from './scripts/ci/import-rules.mjs'

export default ts.config(
  { ignores: ['.astro', '.claude', '.cloudflare', '.playwright', '.wrangler', 'dist', 'public'] },
  js.configs.recommended,
  ts.configs.recommended,
  ...importChecks(['tests/api.test.ts']),
  astro.configs.recommended,
  astro.configs['flat/jsx-a11y-recommended'],
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      react.configs.flat.recommended,
      react.configs.flat['jsx-runtime'],
      reactHooks.configs.flat.recommended,
      a11y.flatConfigs.recommended,
    ],
    // The automatic detection calls an API that ESLint 10 removed.
    settings: { react: { version } },
    rules: { 'react/prop-types': 'off' },
  },
  {
    files: ['worker/**/*.ts', '*.config.ts'],
    languageOptions: { parserOptions: { project: './tsconfig.worker.json', tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  {
    files: ['src/**/*.{ts,tsx}', 'astro.config.ts'],
    languageOptions: { parserOptions: { project: './tsconfig.json', tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  {
    files: ['tests/*.ts'],
    languageOptions: { parserOptions: { project: './tsconfig.test.json', tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  {
    files: ['tests/e2e/**/*.ts', 'playwright.config.ts'],
    languageOptions: { parserOptions: { project: './tsconfig.e2e.json', tsconfigRootDir: import.meta.dirname } },
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  }
)
