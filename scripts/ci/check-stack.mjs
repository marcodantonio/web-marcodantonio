import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { isDeepStrictEqual } from 'node:util'

/**
 * @typedef {Record<string, string>} Versions
 * @typedef {{ dependencies?: Versions, devDependencies?: Versions, scripts?: Versions, allowScripts?: Record<string, boolean> }} Manifest
 * @typedef {Manifest & { name?: string, version?: string }} LockEntry
 * @typedef {{ name: string, node: string, npm: string, manifest: Manifest, packages: Record<string, LockEntry>, read: (file: string) => string, has: (file: string) => boolean }} Project
 */

/** @param {string} directory @returns {Project} */
function loadProject(directory) {
  /** @param {string} file */
  const read = (file) => readFileSync(resolve(directory, file), 'utf8')

  return {
    name: resolve(directory),
    read,
    has: (file) => existsSync(resolve(directory, file)),
    node: read('.nvmrc').trim(),
    npm: read('.npm-version').trim(),
    manifest: JSON.parse(read('package.json')),
    packages: JSON.parse(read('package-lock.json')).packages,
  }
}

/**
 * @param {Project} project
 * @param {string} key
 * @param {string | undefined} spec
 * @param {'dependencies' | 'devDependencies'} group
 */
function checkPin({ name, packages }, key, spec, group) {
  const exact = /^(?:npm:(.+)@)?(\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?)$/u.exec(spec ?? '')
  const entry = packages['node_modules/' + key]

  if (
    !exact ||
    packages[''][group]?.[key] !== spec ||
    entry?.version !== exact[2] ||
    (entry.name ?? key) !== (exact[1] ?? key)
  ) {
    throw new Error(`${name}: pin ${key} to an exact version and refresh package-lock.json`)
  }
}

/** Check each manifest independently and compare only dependencies shared by the supplied projects. @param {Project[]} projects */
export function checkStacks(projects) {
  const versions = new Map()

  for (const project of projects) {
    const { name, node, manifest } = project

    if (!/^\d+\.\d+\.\d+$/u.test(node) || node !== projects[0].node) {
      throw new Error(`Node version mismatch in ${name}. Check .nvmrc against ${projects[0].name}.`)
    }

    if (!/^\d+\.\d+\.\d+$/u.test(project.npm) || project.npm !== projects[0].npm) {
      throw new Error('Check the npm version in ' + name + '/.npm-version')
    }

    if (!isDeepStrictEqual(manifest.allowScripts, projects[0].manifest.allowScripts)) {
      throw new Error('The install script permissions differ in ' + name)
    }

    const groups = /** @type {const} */ (['dependencies', 'devDependencies'])

    for (const group of groups) {
      const keys = new Set([...Object.keys(manifest[group] ?? {}), ...Object.keys(project.packages[''][group] ?? {})])

      for (const key of keys) {
        const spec = manifest[group]?.[key]
        checkPin(project, key, spec, group)
        const previous = versions.get(key)

        if (previous && previous.spec !== spec) {
          throw new Error(`${key} differs between ${previous.name} (${previous.spec}) and ${name} (${spec})`)
        }

        versions.set(key, { name, spec })
      }
    }
  }

  return versions.size
}

/** Validate the common toolchain without requiring any neighboring checkout. @param {Pick<Project, 'name' | 'manifest' | 'has'>} project */
export function checkWebBaseline({ name, manifest, has }) {
  for (const [script, allowed] of Object.entries(manifest.allowScripts ?? {})) {
    if (allowed !== false && (allowed !== true || !/@\d+\.\d+\.\d+$/u.test(script))) {
      throw new Error(name + ': limit install script approvals to reviewed versions')
    }
  }

  if (!manifest.dependencies?.i18next) {
    throw new Error(name + ': missing i18next for web translations')
  }

  if (manifest.dependencies['@simplewebauthn/browser']) {
    for (const file of ['src/lib/webauthn-support.ts', 'src/lib/password-policy.ts']) {
      if (!has(file)) {
        throw new Error(name + ': missing account policy ' + file)
      }
    }
  }

  const required = [
    '@axe-core/playwright',
    '@cloudflare/vite-plugin',
    '@cloudflare/vitest-plugin',
    '@eslint/js',
    '@playwright/test',
    '@types/node',
    '@typescript/native',
    '@vitest/coverage-istanbul',
    'cf',
    'eslint',
    'eslint-import-resolver-typescript',
    'eslint-plugin-import-x',
    'eslint-plugin-jsx-a11y',
    'globals',
    'husky',
    'prettier',
    'typescript',
    'typescript-eslint',
    'vite',
    'vitest',
  ]

  for (const tool of required) {
    if (!manifest.devDependencies?.[tool]) {
      throw new Error(`${name}: missing development tool ${tool}`)
    }
  }

  const scripts = manifest.scripts ?? {}

  if (!scripts['db:migrate:local']) {
    throw new Error(`${name}: missing database command db:migrate:local`)
  }

  const stages = scripts.check?.split(' && ') ?? []
  const astro = Boolean(manifest.dependencies?.astro)
  const astroChecks = has('tsconfig.cloudflare.json')
    ? ['tsconfig.node.json', 'tsconfig.cloudflare.json']
    : ['tsconfig.json', 'tsconfig.worker.json']
  const application = astro
    ? ['astro check', ...astroChecks.map((file) => 'tsc --noEmit -p ' + file)]
    : ['tsc --noEmit', 'tsc --noEmit -p tsconfig.app.json']
  const commands = {
    format: 'prettier --write .',
    'format:check': 'prettier --check .',
    'stack:check': 'node scripts/ci/check-stack.mjs',
    'test:tooling': 'node --test "scripts/ci/*.test.mjs"',
    'secrets:tracked:check': 'node scripts/ci/check-tracked-secrets.mjs',
    'audit:dependencies': 'npm audit --audit-level=moderate',
    'deploy:check': 'npm run cloudflare:config:check',
    'db:prune': 'node scripts/ci/d1-prune.mjs',
    'd1:preflight:local': 'node scripts/d1-preflight.mjs',
    'db:backup': 'node scripts/backup.mjs',
    'db:restore:check': 'node scripts/ci/d1-restore.mjs',
    'bundle:check': 'node scripts/ci/enforce-bundle-gate.mjs' + (astro ? '' : ' --assets-dir dist/assets'),
    'test:coverage': 'node scripts/ci/coverage-runner.mjs',
    'verify:test': 'node scripts/ci/coverage-runner.mjs --gate',
    'worker:smoke': 'node scripts/worker-smoke.mjs' + (astro ? '' : ' --build'),
    typegen: astro ? 'astro sync && cf workers types' : 'cf workers types --quiet',
    lint: 'npm run typegen && npm run lint:code && npm run format:check',
    'lint:code': 'eslint . --max-warnings 0',
    typecheck: 'npm run typegen && npm run typecheck:code && npm run typecheck:tests',
    'typecheck:code': ['npm run typecheck:tooling', ...application].join(' && '),
    'typecheck:tests': astro
      ? 'tsc --noEmit -p tsconfig.test.json && tsc --noEmit -p tsconfig.e2e.json'
      : 'tsc --noEmit -p tsconfig.tests.json && tsc --noEmit -p tsconfig.ui-tests.json && node scripts/ci/check-test-typecheck-coverage.mjs',
    'typecheck:tooling': 'tsc --noEmit -p tsconfig.tooling.json',
  }

  for (const [step, expected] of Object.entries(commands)) {
    if (scripts[step] !== expected) {
      throw new Error(`${name}: expected ${step} to run ${expected}`)
    }
  }

  let previous = -1

  for (const step of [
    'stack:check',
    'secrets:tracked:check',
    'verify:docs',
    'test:tooling',
    'audit:dependencies',
    'audit:outbound-fetch:check',
    'cloudflare:config:check',
    'format:check',
    'typegen',
    'lint:code',
    'typecheck:code',
    'typecheck:tests',
    'build',
    'bundle:check',
    'verify:test',
    'worker:smoke',
  ]) {
    const index = stages.indexOf('npm run ' + step)

    if (!scripts[step] || index <= previous || stages.lastIndexOf('npm run ' + step) !== index) {
      throw new Error(`${name}: missing, repeated or out-of-order local check ${step}`)
    }

    previous = index
  }

  if (scripts['verify:local'] !== 'npm run check && npm run test:e2e' || scripts['test:e2e'] !== 'playwright test') {
    throw new Error(`${name}: verify:local must run check and the complete Playwright suite`)
  }
}

/** Compare exact sources only where the same implementation is used. @param {Project[]} projects @param {string[]} files */
function compareFiles([first, ...peers], files) {
  if (!peers.length) {
    return 0
  }

  for (const file of files) {
    const expected = first.read(file)

    for (const peer of peers) {
      if (peer.read(file) !== expected) {
        throw new Error(`${file} differs between ${first.name} and ${peer.name}`)
      }
    }
  }

  return files.length
}

/**
 * Local builds stay independent. An explicit comparison checks the universal
 * tooling and any shared components used by at least two of the supplied sites.
 * @param {Project[]} projects
 */
export function checkWebFiles(projects) {
  /** @param {string} tool */
  const using = (tool) =>
    projects.filter(({ manifest }) => manifest?.dependencies?.[tool] || manifest?.devDependencies?.[tool])
  const checks = [
    'cf-command',
    'cloudflare-release',
    'check-stack',
    'check-tracked-secrets',
    'web-options',
    'd1-backup',
    'd1-migrations',
    'd1-prune',
    'check-docs',
    'd1-restore',
    'd1-result',
    'd1-sql-tokens',
    'enforce-bundle-gate',
    'import-rules',
    'outbound-fetch-ast',
  ]
  const base = compareFiles(projects, [
    '.npmrc',
    'tsconfig.tooling.json',
    'config/playwright-base.ts',
    'config/vitest-base.ts',
    'tests/e2e/axe.ts',
    'src/lib/feedback.ts',
    'tests/feedback.test.ts',
    'worker/lib/rate-limit-decision.ts',
    'tests/rate-limit-decision.test.ts',
    'worker/modules/mail-contract.ts',
    'tests/mail-contract.test.ts',
    'worker/lib/api-error.ts',
    'tests/api-error.test.ts',
    'config/eslint-base.mjs',
    'config/prettier-base.mjs',
    'tsconfig.base.json',
    'scripts/d1-preflight.mjs',
    'scripts/ci/eslint-typescript.test.mjs',
    'tests/application-log.test.ts',
    'worker/lib/http-adapters.ts',
    'worker/lib/input-limit.ts',
    'tests/http-adapters.test.ts',
    'tests/input-limit.test.ts',
    'scripts/ci/web-config.test.mjs',
    'scripts/ci/coverage-runner.mjs',
    'scripts/ci/coverage-reporter.mjs',
    'scripts/ci/coverage-contract.test.mjs',
    'src/i18n/locale.ts',
    'src/lib/http-client.ts',
    'src/styles/interaction-base.css',
    'tests/d1-access.test.ts',
    'tests/e2e/browser-fixtures.ts',
    'tests/e2e/responsive.spec.ts',
    'tests/http-client.test.ts',
    'tests/http-security.test.ts',
    'tests/i18n-locale.test.ts',
    'tests/json-input.test.ts',
    'tests/mail-templates.test.ts',
    'tests/translation-keys.ts',
    'tests/worker-observability.test.ts',
    'worker/lib/d1-access.ts',
    'worker/lib/health.ts',
    'worker/lib/http-security.ts',
    'worker/lib/json-input.ts',
    'worker/lib/safe-log.ts',
    'worker/modules/mail-templates.ts',
    'src/lib/theme-preference.ts',
    'tests/theme-preference.test.ts',
    'scripts/worker-smoke.mjs',
    'scripts/ci/local-target.test.mjs',
    ...checks.flatMap((check) => ['scripts/ci/' + check + '.mjs', 'scripts/ci/' + check + '.test.mjs']),
  ])
  const astro = compareFiles(using('astro'), ['scripts/ci/astro-fetch.mjs'])
  const openapi = compareFiles(using('@apidevtools/swagger-parser'), [
    'scripts/ci/generate-openapi.mjs',
    'scripts/ci/validate-openapi.mjs',
    'scripts/ci/validate-openapi.test.mjs',
  ])
  const ui = compareFiles(using('radix-ui'), [
    'src/components/ui/alert-dialog.tsx',
    'src/components/ui/badge.tsx',
    'src/components/ui/button.tsx',
    'src/components/ui/card.tsx',
    'src/components/ui/dialog.tsx',
    'src/components/ui/dropdown-menu.tsx',
    'src/components/ui/input.tsx',
    'src/components/ui/select.tsx',
    'src/components/ui/sheet.tsx',
    'src/components/ui/checkbox.tsx',
    'src/components/ui/alert-dialog-parts.ts',
    'src/components/ui/badge-parts.ts',
    'src/components/ui/card-parts.ts',
    'src/components/ui/dialog-parts.ts',
    'src/components/ui/dropdown-menu.css',
    'src/components/ui/dropdown-menu-shortcut.css',
    'src/components/ui/label.tsx',
    'src/components/ui/label.css',
    'src/components/ui/progress.tsx',
    'src/components/ui/progress.css',
    'src/components/ui/textarea.tsx',
    'src/lib/use-adopted-styles.ts',
    'src/lib/turnstile-loader.ts',
  ])

  /** @param {string} file */
  const withFile = (file) => projects.filter((project) => project.has?.(file))
  const optional = [
    'src/lib/toast-feedback.ts',
    'tests/toast-feedback.test.ts',
    'src/lib/inline-feedback.ts',
    'tests/inline-feedback.test.ts',
    'worker/lib/pbkdf2.ts',
    'tests/pbkdf2.test.ts',
    'worker/lib/session-time.ts',
    'tests/session-time.test.ts',
    'worker/lib/totp-core.ts',
    'tests/totp-core.test.ts',
    'src/lib/phone-countries.ts',
    'tests/phone-countries.test.ts',
    'worker/lib/turnstile-request.ts',
    'tests/turnstile-request.test.ts',
    'scripts/ci/backup-r2.test.mjs',
    'scripts/ops/backup-r2-manifest.mjs',
    'scripts/ops/backup-r2-manifest.d.mts',
    'config/eslint-astro.mjs',
    'config/eslint-react.mjs',
    'scripts/ci/outbound-fetch-turnstile.mjs',
    'tests/passkey-login.test.ts',
    'src/lib/password-feedback.ts',
    'tests/password-feedback.test.ts',
    'src/lib/turnstile-token.ts',
    'tests/turnstile-token.test.ts',
    'tests/password-record.test.ts',
    'tests/session-cookie.test.ts',
    'tests/three-lifecycle.test.ts',
    'worker/lib/passkey-login.ts',
    'worker/lib/password.ts',
    'worker/lib/session-cookie.ts',
    'src/lib/three-lifecycle.ts',
    'scripts/ai-workflow.mjs',
    'scripts/ci/d1-schema-sql.mjs',
    'src/i18n/catalog.ts',
    'tests/i18next-catalog.test.ts',
    'tests/login-action.test.ts',
    'src/lib/password-policy.ts',
    'src/lib/model-context.ts',
    'src/lib/turnstile-script.ts',
    'src/lib/webauthn-support.ts',
  ].reduce((count, file) => count + compareFiles(withFile(file), [file]), 0)
  const publishing = compareFiles(withFile('scripts/publish.mjs'), [
    'scripts/dev.mjs',
    'tests/bounded-input.test.ts',
    'tests/http-response.test.ts',
    'worker/lib/bounded-input.ts',
    'worker/lib/http-response.ts',
    'scripts/ci/publish.mjs',
    'scripts/cf.mjs',
    'scripts/ci/database.test.mjs',
    'scripts/ci/check-public.mjs',
    'scripts/ci/check-public.test.mjs',
    'scripts/ci/preview.mjs',
    'scripts/ci/preview.test.mjs',
    'scripts/ci/publish.test.mjs',
    'scripts/ci/deploy-dry-run.test.mjs',
  ])
  const statistics = compareFiles(
    projects.filter((project) => project.manifest?.scripts?.stats),
    [
      'src/lib/consent-policy.ts',
      'src/lib/consent-state.ts',
      'src/lib/visit-tracking.ts',
      'worker/modules/visit-source.ts',
    ]
  )

  return base + astro + openapi + ui + optional + publishing + statistics
}

if (import.meta.main) {
  const projects = [process.cwd(), ...process.argv.slice(2)].map(loadProject)

  for (const project of projects) {
    checkWebBaseline(project)
  }

  const count = checkStacks(projects)
  const files = checkWebFiles(projects)

  if (files) {
    console.log(`Matched ${files} shared files across the projects that use them.`)
  }

  console.log(
    `Verified ${count} direct packages across ${projects.length} project(s) using Node ${projects[0].node} and npm ${projects[0].npm} pins.`
  )
}
