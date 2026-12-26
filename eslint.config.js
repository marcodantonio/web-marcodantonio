import { eslintBase, typedProject, typescriptRecommended } from './config/eslint-base.mjs'
import { astroRecommended } from './config/eslint-astro.mjs'
import { reactRecommended } from './config/eslint-react.mjs'
import globals from 'globals'
import ts from 'typescript-eslint'

export default ts.config(
  { ignores: ['.astro', '.claude', '.cloudflare', '.playwright', '.wrangler', 'dist', 'public'] },
  ...eslintBase(['tests/api.test.ts']),
  typescriptRecommended,
  ...astroRecommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: reactRecommended,
    rules: { 'react/prop-types': 'off' },
  },
  typedProject(['worker/**/*.ts', '*.config.ts'], './tsconfig.worker.json'),
  typedProject(['src/**/*.{ts,tsx}', 'astro.config.ts'], './tsconfig.json'),
  typedProject(['tests/*.ts'], './tsconfig.test.json'),
  typedProject(['tests/e2e/**/*.ts', 'playwright.config.ts'], './tsconfig.e2e.json')
)
