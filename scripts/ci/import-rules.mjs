import { flatConfigs } from 'eslint-plugin-import-x'

/**
 * Resolve aliases in the TypeScript project that owns the importing file.
 * @param {string[]} files
 * @param {string | string[]} project
 * @returns {import('eslint').Linter.Config}
 */
export function importProject(files, project) {
  return {
    files,
    settings: {
      'import-x/resolver': {
        typescript: { project, alwaysTryTypes: true, noWarnOnMultipleProjects: true },
      },
    },
  }
}

/**
 * Enforce the full preset and recognize only the runtime modules available in each scope.
 * @param {string[]} workerTests
 * @returns {import('eslint').Linter.Config[]}
 */
export function importChecks(workerTests) {
  return [
    {
      ...flatConfigs.recommended,
      ...importProject(['**/*.{ts,tsx}'], './tsconfig.json'),
    },
    {
      files: ['worker/**/*.ts'],
      settings: { 'import-x/core-modules': ['cloudflare:workers'] },
    },
    {
      files: workerTests,
      settings: { 'import-x/core-modules': ['cloudflare:workers', 'cloudflare:test'] },
    },
  ]
}
