import { typedProject } from './eslint-base.mjs'
import astro from 'eslint-plugin-astro'

/** Check Astro templates for syntax and accessibility issues. */
export const astroRecommended = [astro.configs.recommended, astro.configs['flat/jsx-a11y-recommended']]

/** Astro sites with separate Worker, unit and browser projects. */
export function astroProjects(sourceFiles) {
  return [
    typedProject(['worker/**/*.ts', '*.config.ts', 'config/*.ts'], './tsconfig.worker.json'),
    typedProject([...sourceFiles, 'astro.config.ts'], './tsconfig.json'),
    typedProject(['tests/*.ts'], './tsconfig.test.json'),
    typedProject(['tests/e2e/**/*.ts', 'tests/dom/**/*.ts', 'playwright.config.ts'], './tsconfig.e2e.json'),
  ]
}
