import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { isDeepStrictEqual } from 'node:util'
import { checkStructure, projectRoots } from './web-workspace.mjs'

/**
 * @typedef {Record<string, string>} Versions
 * @typedef {{ name?: string, dependencies?: Versions, devDependencies?: Versions, scripts?: Versions, allowScripts?: Record<string, boolean> }} Manifest
 * @typedef {Manifest & { version?: string }} LockEntry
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
    for (const file of ['src/lib/webauthn-support.ts', 'src/lib/password-policy.ts', 'src/lib/login-response.ts']) {
      if (!has(file)) {
        throw new Error(name + ': missing account policy ' + file)
      }
    }
  }

  const packages = { ...manifest.dependencies, ...manifest.devDependencies }

  if (packages.husky || Object.keys(packages).some((key) => key.startsWith('@fontsource-variable/'))) {
    throw new Error(name + ': use native Git hooks and local Astro fonts')
  }

  for (const renderer of [
    'react',
    'react-dom',
    '@astrojs/react',
    '@types/react',
    '@types/react-dom',
    '@vitejs/plugin-react',
  ]) {
    if (Object.hasOwn(packages, renderer)) {
      throw new Error(name + ': native Astro UI cannot depend on ' + renderer)
    }
  }

  if (packages.zod || packages['lucide-react']) {
    throw new Error(name + ': use astro/zod and local SVGs')
  }

  const required = [
    '@apidevtools/swagger-parser',
    '@astrojs/check',
    '@axe-core/playwright',
    '@cloudflare/vite-plugin',
    '@cloudflare/vitest-plugin',
    '@eslint/js',
    '@playwright/test',
    '@types/node',
    '@typescript/native',
    '@vitest/browser-playwright',
    '@vitest/coverage-istanbul',
    'cf',
    'eslint',
    'eslint-import-resolver-typescript',
    'eslint-plugin-astro',
    'eslint-plugin-import-x',
    'eslint-plugin-jsx-a11y',
    'globals',
    'prettier',
    'prettier-plugin-astro',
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

  if (scripts['openapi:check'] !== 'node scripts/verify-openapi-contract.mjs') {
    throw new Error(name + ': unexpected local command openapi:check')
  }

  if (!scripts['db:migrate:local']) {
    throw new Error(`${name}: missing database command db:migrate:local`)
  }

  const stages = scripts.check?.split(' && ') ?? []

  if (!manifest.dependencies?.astro || !manifest.dependencies['@astrojs/cloudflare']) {
    throw new Error(name + ': missing Astro or Cloudflare adapter')
  }

  const commands = {
    prepare: 'node scripts/ci/prepare-hooks.mjs',
    deploy: 'node scripts/ci/deploy.mjs',
    'verify:docs': 'node scripts/ci/web-checks.mjs docs && git diff --check && git diff --cached --check',
    'verify:wiring': 'node scripts/ci/web-checks.mjs wiring',
    'verify:project': 'node scripts/ci/web-checks.mjs project',
    'db:migrate:local': 'node scripts/ci/web-checks.mjs migrate-local',
    'audit:server-boundary:check': 'node scripts/ci/web-checks.mjs server',
    'design-system:check': 'node scripts/ci/web-checks.mjs ui',
    'cloudflare:config:check': 'node scripts/ci/check-cloudflare-config.mjs',
    build: 'astro build --mode verification',
    'build:production': 'astro build',
    stats: 'node scripts/visits-report.mjs',
    'stats:generate': 'node scripts/generate-visits-report.mjs',
    format: 'prettier --write .',
    'format:check': 'prettier --check .',
    'stack:check': 'node scripts/ci/check-stack.mjs',
    'test:tooling': 'node --test "scripts/ci/*.test.mjs"',
    'secrets:tracked:check': 'node scripts/ci/check-tracked-secrets.mjs',
    'secrets:worker:check': 'node scripts/ci/check-worker-secrets.mjs',
    'audit:architecture': 'node scripts/ci/audit-architecture.mjs',
    'test:e2e:mobile': 'playwright test --project=phone --project=tablet',
    'audit:dependencies': 'npm audit --audit-level=moderate',
    'deploy:check': 'npm run cloudflare:config:check',
    'db:prune': 'node scripts/ci/d1-prune.mjs',
    'mail:inbox': 'node scripts/mail-inbox.mjs',
    dev: 'node scripts/dev.mjs',
    'demo:local': 'npm run build && node scripts/ci/demo-local.mjs',
    start: 'npm run dev',
    database: 'npm run db:migrate:local --',
    'dev:worker:inbox': 'node scripts/dev-worker-inbox.mjs',
    'd1:preflight': 'node scripts/ci/d1-preflight.mjs',
    'd1:preflight:local': 'node scripts/d1-preflight.mjs',
    'db:backup': 'node scripts/backup.mjs',
    'db:restore:check': 'node scripts/ci/d1-restore.mjs',
    'bundle:check': 'node scripts/ci/enforce-bundle-gate.mjs',
    'test:dom': 'vitest run --project chrome',
    'test:api': 'vitest run --project worker',
    'test:node': 'vitest run --project node',
    'api:contracts:check': 'node scripts/ci/check-api-catalog.mjs',
    'test:coverage': 'node scripts/ci/coverage-runner.mjs',
    'verify:test': 'node scripts/ci/coverage-runner.mjs --gate',
    'worker:smoke': 'node scripts/worker-smoke.mjs',
    typegen: 'astro sync && cf workers types',
    lint: 'npm run typegen && npm run lint:code && npm run format:check',
    'lint:code': 'node --max-old-space-size=8192 ./node_modules/eslint/bin/eslint.js . --max-warnings 0',
    typecheck: 'npm run typegen && npm run typecheck:code && npm run typecheck:tests',
    'typecheck:code': 'npm run typecheck:tooling && astro check && node scripts/ci/web-checks.mjs types',
    'typecheck:tests': 'node scripts/ci/web-checks.mjs types-tests',
    'typecheck:tooling': 'node scripts/ci/web-checks.mjs types-tooling',
  }

  for (const [step, expected] of Object.entries(commands)) {
    if (scripts[step] !== expected) {
      throw new Error(`${name}: expected ${step} to run ${expected}`)
    }
  }

  let previous = -1

  for (const step of [
    'verify:wiring',
    'stack:check',
    'secrets:tracked:check',
    'secrets:worker:check',
    'verify:docs',
    'verify:project',
    'test:tooling',
    'audit:dependencies',
    'audit:server-boundary:check',
    'audit:outbound-fetch:check',
    'cloudflare:config:check',
    'design-system:check',
    'format:check',
    'typegen',
    'lint:code',
    'typecheck:code',
    'typecheck:tests',
    'build',
    'bundle:check',
    'verify:test',
    'api:contracts:check',
    'worker:smoke',
  ]) {
    const index = stages.indexOf('npm run ' + step)

    if (!scripts[step] || index <= previous || stages.lastIndexOf('npm run ' + step) !== index) {
      throw new Error(`${name}: missing, repeated or out-of-order local check ${step}`)
    }

    previous = index
  }

  const release = scripts['test:e2e:release']?.split(' ')

  if (release) {
    // Sign-in, forms and booking stay in the shorter selection of each site that has them.
    const critical = [
      'responsive',
      'web-journey',
      'auth',
      'auth-security',
      'auth-passkey',
      'credentials-ui',
      'public-catalog',
      'calendar-native',
      'public-listings',
      'turnstile',
    ]
    const journeys = critical
      .filter((file) => ['ts', 'mjs'].some((type) => has(`tests/e2e/${file}.spec.${type}`)))
      .map((file) => file + '.spec')

    if (
      release[0] !== 'playwright' ||
      release[1] !== 'test' ||
      !journeys.every((file) => release.includes(file)) ||
      !release.slice(2).every((file) => /^[a-z\d-]+\.spec$/u.test(file))
    ) {
      throw new Error(`${name}: missing critical Playwright journeys`)
    }
  }

  // A site without a release selection runs the complete suite.
  const suite = release ? 'test:e2e:release' : 'test:e2e'

  if (scripts['verify:local'] !== 'npm run check && npm run ' + suite || scripts['test:e2e'] !== 'playwright test') {
    throw new Error(`${name}: verify:local must run check and the Playwright journeys`)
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
    'source-boundaries',
    'cf-command',
    'cloudflare-release',
    'cloudflare-config',
    'release-steps',
    'check-stack',
    'web-workspace',
    'check-tracked-secrets',
    'check-worker-secrets',
    'audit-architecture',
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
    'check-unused-imports',
  ]
  const base = compareFiles(projects, [
    '.npmrc',
    'config/browser-server.ts',
    'config/rate-limit.ts',
    'config/playwright-startup.ts',
    'worker/lib/bounded-response.ts',
    'worker/modules/visit-http.ts',
    'tests/visit-http.test.ts',
    'tests/turnstile-outcome.test.ts',
    'tests/web-journey.test.ts',
    'scripts/ci/database-binding.test.mjs',
    'scripts/ci/demo-local.mjs',
    'scripts/ci/demo-local.test.mjs',
    'tests/dom/public-flow.browser.test.ts',
    'scripts/ci/playwright-startup.test.mjs',
    'worker/lib/route-registration.ts',
    'prettier.config.mjs',
    'public/theme.js',
    'scripts/backup.mjs',
    'scripts/ci/deploy.mjs',
    'scripts/ci/release-fixture.mjs',
    'scripts/ci/astro-zod.mjs',
    'scripts/ci/publish.mjs',
    'scripts/ci/tsconfig.test.mjs',
    'scripts/ci/web-behavior.test.mjs',
    'scripts/ci/site-behavior.test.mjs',
    'worker/lib/csrf-origin.ts',
    'tests/csrf-origin.test.ts',
    'worker/lib/rate-limit-policy.ts',
    'src/components/ui/native-field.ts',
    'tests/dom/native-field-parts.browser.test.ts',
    'src/lib/resources/shared-read.ts',
    'tests/shared-read.test.ts',
    'src/lib/resources/exclusive-action.ts',
    'tests/exclusive-action.test.ts',
    'tests/dom/pending-buttons.browser.test.ts',
    'src/components/ui/native-button.ts',
    'src/lib/visit-adapter.ts',
    'src/middleware-http.server.ts',
    'tests/dom/theme-bootstrap.browser.test.ts',
    'tests/middleware-http.test.ts',
    'tests/native-button.test.ts',
    'tests/native-router-core.test.ts',
    'tests/safe-log.test.ts',
    'worker/lib/native-router-core.ts',
    'src/lib/theme-controls.ts',
    'src/i18n/language-cookie.ts',
    'src/i18n/preference.ts',
    'worker/lib/home-language.ts',
    'worker/lib/edge-address.ts',
    'tests/edge-address.test.ts',
    'worker/lib/request-view.ts',
    'worker/lib/request-query.ts',
    'src/lib/document-navigation.ts',
    'src/lib/required-control.ts',
    'worker/lib/http-response.ts',
    'tests/http-response.test.ts',
    'tsconfig.tooling.json',
    'playwright.config.ts',
    'src/styles/document-reset.css',
    'scripts/ci/d1-preflight-core.mjs',
    'scripts/ci/d1-preflight.test.mjs',
    'tests/http-fetch.test.ts',
    'worker/modules/visit-context.ts',
    'config/playwright-base.ts',
    'config/local-chrome.ts',
    'config/browser-project.ts',
    'scripts/ci/browser-project.test.mjs',
    'tests/dom/toast-host.browser.test.ts',
    'tests/dom/consent.browser.test.ts',
    'tests/dom/visit-tracking.browser.test.ts',
    'tests/dom/turnstile.browser.test.ts',
    'tests/dom/theme-preference.browser.test.ts',
    'config/shared-coverage.ts',
    'src/lib/adopted-styles.ts',
    'tests/dom/adopted-styles.browser.test.ts',
    'tests/dom/toast-styles.browser.test.ts',
    'tests/dom/visit-queue.browser.test.ts',
    'tests/visit-data.test.ts',
    'tests/sitemap-xml.test.ts',
    'tests/turnstile-proof.test.ts',
    'scripts/ci/generate-api-catalog.mjs',
    'scripts/ci/generate-api-catalog.test.mjs',
    'config/vitest-base.ts',
    'tests/e2e/axe.ts',
    'tests/e2e/static-dom.ts',
    'src/components/ui/toast-host.ts',
    'src/styles/toast-feedback.css',
    'src/lib/feedback.ts',
    'tests/feedback.test.ts',
    'worker/lib/turnstile-verification.ts',
    'worker/lib/rate-limit-decision.ts',
    'tests/rate-limit-decision.test.ts',
    'worker/modules/mail-contract.ts',
    'tests/mail-contract.test.ts',
    'worker/lib/api-error.ts',
    'tests/api-error.test.ts',
    'eslint.config.js',
    'tsconfig.json',
    'tsconfig.worker.json',
    'tsconfig.test.json',
    'tsconfig.e2e.json',
    'config/prettier-base.mjs',
    'tsconfig.base.json',
    'scripts/mail-inbox.mjs',
    'scripts/dev-inbox.mjs',
    'scripts/ci/dev-inbox.test.mjs',
    'scripts/d1-preflight.mjs',
    'scripts/ci/eslint-typescript.test.mjs',
    'scripts/ci/check-test-typecheck-coverage.mjs',
    'tests/application-log.test.ts',
    'worker/lib/http-adapters.ts',
    'worker/lib/input-limit.ts',
    'worker/lib/route-path.ts',
    'tests/route-path.test.ts',
    'src/lib/input-validation.ts',
    'src/lib/browser-navigation.ts',
    'tests/dom/browser-navigation.browser.test.ts',
    'src/lib/theme-icon.ts',
    'tests/theme-icon.test.ts',
    'worker/lib/input-validation.ts',
    'tests/input-validation.test.ts',
    'tests/http-adapters.test.ts',
    'tests/input-limit.test.ts',
    'scripts/ci/web-config.test.mjs',
    'scripts/ci/coverage-runner.mjs',
    'scripts/ci/web-checks.mjs',
    'scripts/ci/web-checks.test.mjs',
    'scripts/ci/prepare-hooks.mjs',
    'scripts/ci/prepare-hooks.test.mjs',
    'scripts/ci/font-assets.test.mjs',
    'src/components/site-fonts.astro',
    'scripts/ci/coverage-reporter.mjs',
    'scripts/ci/coverage-contract.test.mjs',
    'scripts/ci/validate-api-catalog.mjs',
    'scripts/ci/validate-api-catalog.test.mjs',
    'scripts/ci/api-catalog-coverage.test.mjs',
    'src/i18n/locale.ts',
    'src/lib/http-client.ts',
    'src/styles/interaction-base.css',
    'tests/d1-access.test.ts',
    'tests/e2e/browser-fixtures.ts',
    'tests/e2e/responsive.spec.ts',
    'tests/http-client.test.ts',
    'tests/http-security.test.ts',
    'tests/i18n-locale.test.ts',
    'tests/translation-store.test.ts',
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
  const astro = compareFiles(using('astro'), [
    'config/astro-base.ts',
    'config/font-base.ts',
    'config/worker-defaults.ts',
    'src/i18n/language-paths.ts',
    'src/i18n/locale-paths.ts',
    'worker/lib/route-policy.ts',
    'src/lib/sitemap.ts',
    'src/lib/locale-urls.ts',
    'scripts/dev.mjs',
    'scripts/dev-worker-inbox.mjs',
    'scripts/ci/astro-site.test.mjs',
    'scripts/ci/astro-fetch.mjs',
    'scripts/ci/astro-source.ts',
  ])
  const baseline = compareFiles(
    projects.filter((project) => project.has?.('scripts/ci/d1-preflight-schema.mjs')),
    ['scripts/ci/d1-preflight.mjs', 'scripts/ci/d1-preflight-schema.mjs']
  )
  const openapi = compareFiles(using('@apidevtools/swagger-parser'), [
    'scripts/ci/openapi-docs.mjs',
    'scripts/ci/check-api-catalog.mjs',
    'scripts/ci/check-api-catalog.test.mjs',
    'scripts/ci/generate-api-linkset.mjs',
    'scripts/ci/generate-api-linkset.test.mjs',
    'scripts/ci/validate-api-linkset.mjs',
    'scripts/verify-openapi-contract.mjs',
    'scripts/ci/openapi-docs.test.mjs',
    'scripts/ci/generate-openapi.mjs',
    'scripts/generate-visits-report.mjs',
    'scripts/ci/api-path-parameters.test.mjs',
    'scripts/ci/validate-openapi.mjs',
    'scripts/ci/validate-openapi.test.mjs',
  ])
  const controls = projects.filter((project) => project.has?.('src/styles/native-controls.css'))
  const ui = compareFiles(controls, [
    'src/components/ui/button-spinner.css',
    'src/components/ui/portal-motion.css',
    'src/components/ui/dropdown-menu.css',
    'src/components/ui/dropdown-menu-shortcut.css',
    'src/styles/foundation.css',
    'src/components/ui/button.css',
    'src/components/ui/dialog.css',
    'src/components/ui/sheet.css',
    'src/styles/native-controls.css',
    'src/components/ui/select.css',
    'src/components/ui/card.css',
    'src/components/ui/badge.css',
    'src/components/ui/input.css',
    'src/components/ui/textarea.css',
    'src/components/ui/checkbox.css',
    'src/components/ui/label.css',
    'src/components/ui/progress.css',
    'src/lib/turnstile-loader.ts',
    'src/components/ui/alert-dialog-parts.ts',
    'src/components/ui/badge-parts.ts',
    'src/components/ui/card-parts.ts',
    'src/components/ui/dialog-parts.ts',
    'src/components/ui/dropdown-menu-position.ts',
    'src/components/ui/native-button.ts',
    'src/components/ui/native-field.ts',
    'src/components/ui/primitive-styles.ts',
    'src/components/ui/slot-props.ts',
    'src/components/ui/toast-host.ts',
  ])

  /** @param {string} file */
  const withFile = (file) => projects.filter((project) => project.has?.(file))
  const optional = [
    'tests/i18n-adapter.test.ts',
    'config/demo-worker.mjs',
    'scripts/ci/demo-worker.mjs',
    'scripts/ci/demo-worker.test.mjs',
    'tests/session-flow.test.ts',
    'src/features/auth/registration-fields.ts',
    'tests/registration-fields.test.ts',
    'src/components/ui/primitive-styles.ts',
    'src/lib/auth-flow.ts',
    'src/lib/consent-controls.ts',
    'tests/auth-flow.test.ts',
    'tests/auth-equivalence.test.ts',
    'tests/crypto-base64url.test.ts',
    'tests/crypto-hex.test.ts',
    'tests/dom/button-slot.browser.test.ts',
    'tests/dom/consent-controls.browser.test.ts',
    'tests/dom/icons.browser.test.ts',
    'tests/e2e/primitive-contract.css',
    'tests/native-select.test.ts',
    'tests/session-lifecycle.test.ts',
    'worker/lib/crypto-base64url.ts',
    'worker/lib/crypto-hex.ts',
    'worker/lib/session-lifecycle.ts',
    'tests/theme-bootstrap.test.ts',
    'scripts/ci/dev-worker-inbox.test.mjs',
    'src/lib/login-state.ts',
    'src/lib/auth-recovery.ts',
    'tests/auth-recovery.test.ts',
    'worker/lib/recognized-browser.ts',
    'src/lib/browser-choices.ts',
    'tests/browser-choices.test.ts',
    'tests/recognized-browser.test.ts',
    'src/features/auth/passkey-signup.ts',
    'tests/passkey-signup.test.ts',
    'worker/lib/route-selection.ts',
    'tests/route-selection.test.ts',
    'worker/lib/token-crypto.ts',
    'tests/token-crypto.test.ts',
    'worker/lib/oauth.ts',
    'tests/oauth.test.ts',
    'worker/lib/jwt-hmac.ts',
    'tests/jwt-hmac.test.ts',
    'worker/lib/session-access.ts',
    'tests/session-access.test.ts',
    'src/lib/toast-feedback.ts',
    'tests/toast-feedback.test.ts',
    'src/lib/inline-feedback.ts',
    'tests/inline-feedback.test.ts',
    'worker/lib/base64url-bytes.ts',
    'scripts/ops/backup-options.mjs',
    'worker/lib/pbkdf2.ts',
    'worker/lib/password-derivation.ts',
    'tests/pbkdf2.test.ts',
    'worker/lib/session-time.ts',
    'tests/session-time.test.ts',
    'worker/lib/totp-core.ts',
    'tests/totp-core.test.ts',
    'src/lib/phone-prefixes.ts',
    'worker/lib/cache-storage.ts',
    'worker/lib/cache-public.ts',
    'scripts/ai-orchestrator.mjs',
    'scripts/ci/check-design-system.mjs',
    'scripts/ci/fetch-transport.mjs',
    'scripts/openapi/common-schemas.mjs',
    'scripts/openapi/worker-contract.mjs',
    'scripts/visits-report-chapters.mjs',
    'scripts/visits-report-pages.mjs',
    'worker/lib/document-csp.ts',
    'config/font-csp.ts',
    'scripts/ci/font-csp.test.mjs',
    'worker/lib/execution-context.ts',
    'worker/lib/audit-metadata.ts',
    'tests/audit-metadata.test.ts',
    'tests/session-credentials.ts',
    'worker/lib/scheduled-recovery.ts',
    'tests/scheduled-recovery.test.ts',
    'worker/lib/queue-delivery.ts',
    'tests/queue-delivery.test.ts',
    'worker/lib/scheduled-time.ts',
    'worker/lib/password-compute.ts',
    'worker/lib/turnstile-transport.ts',
    'src/lib/verification-code.ts',
    'src/components/ui/password-icon.astro',
    'src/lib/password-visibility.ts',
    'worker/lib/rate-limit-http.ts',
    'worker/lib/turnstile-response.ts',
    'src/lib/visit-request.ts',
    'src/components/ui/icon.astro',
    'src/lib/phone-countries.ts',
    'tests/phone-countries.test.ts',
    'worker/lib/turnstile-request.ts',
    'tests/turnstile-request.test.ts',
    'scripts/ci/backup-r2.test.mjs',
    'scripts/ops/backup-r2-manifest.mjs',
    'scripts/ops/backup-r2-manifest.d.mts',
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
    'worker/lib/password-runtime.ts',
    'worker/lib/session-cookie.ts',
    'worker/lib/session-policy.ts',
    'src/lib/browser-refresh.ts',
    'worker/lib/session-csrf.ts',
    'worker/lib/refresh-family.ts',
    'worker/lib/stored-session.ts',
    'worker/lib/password-namespace.ts',
    'src/lib/three-lifecycle.ts',
    'scripts/ai-workflow.mjs',
    'scripts/ci/d1-schema-sql.mjs',
    'src/i18n/catalog.ts',
    'src/lib/theme-toggle.ts',
    'tests/i18next-catalog.test.ts',
    'tests/login-action.test.ts',
    'src/lib/login-response.ts',
    'tests/login-response.test.ts',
    'src/components/theme-icon.astro',
    'src/lib/password-policy.ts',
    'src/lib/model-context.ts',
    'src/lib/turnstile-script.ts',
    'src/lib/webauthn-support.ts',
  ].reduce((count, file) => count + compareFiles(withFile(file), [file]), 0)
  const publishing = compareFiles(withFile('scripts/cf.mjs'), [
    'src/lib/api-catalog.ts',
    'worker/lib/native-router.ts',
    'tests/native-router.test.ts',
    'tests/bounded-input.test.ts',
    'worker/lib/bounded-input.ts',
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
      'src/lib/visit-data.ts',
      'scripts/visits-report-core.mjs',
      'scripts/ci/visit-core.test.mjs',
      'worker/modules/visit-source.ts',
    ]
  )

  return base + astro + baseline + openapi + ui + optional + publishing + statistics
}

if (import.meta.main) {
  const projects = projectRoots(process.cwd(), process.argv.slice(2)).map(loadProject)

  for (const project of projects) {
    checkWebBaseline(project)
    checkStructure(project)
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
