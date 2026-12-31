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
 * @returns {import('eslint').Linter.Config[]}
 */
export function importChecks() {
  const worker = ['cloudflare:workers']

  return [
    {
      ...flatConfigs.recommended,
      ...importProject(['**/*.ts'], './tsconfig.json'),
    },
    {
      files: ['src/**/*.ts', 'src/**/*.astro'],
      settings: {
        'import-x/core-modules': [
          'astro:actions',
          'astro:assets',
          'astro:content',
          'astro:env/client',
          'astro:i18n',
          'astro:middleware',
          ...worker,
        ],
      },
    },
    { files: ['worker/**/*.ts'], settings: { 'import-x/core-modules': worker } },
    { files: ['tests/**/*.ts'], settings: { 'import-x/core-modules': [...worker, 'cloudflare:test'] } },
  ]
}
