import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkStacks, checkWebBaseline, checkWebFiles } from './check-stack.mjs'

const has = (file) => existsSync(new URL('../../' + file, import.meta.url))

function project(name, dependencies, devDependencies = {}) {
  const versions = { ...dependencies, ...devDependencies }
  const packages = { '': { dependencies, devDependencies } }

  for (const [key, spec] of Object.entries(versions)) {
    const [target, version] = spec.startsWith('npm:')
      ? [spec.slice(4, spec.lastIndexOf('@')), spec.split('@').at(-1)]
      : [key, spec]
    packages['node_modules/' + key] = { name: target, version }
  }

  return { name, node: '26.15.1', npm: '12.2.3', manifest: { dependencies, devDependencies }, packages }
}

test('compares only shared dependencies, including npm aliases and packages absent from the first site', () => {
  const first = project('one', { react: '19.3.1' })
  const second = project('two', { react: '19.3.1', typescript: 'npm:@typescript/typescript6@6.0.2' })
  const third = project('three', {}, { typescript: 'npm:@typescript/typescript6@6.0.2' })
  assert.equal(checkStacks([first, second, third]), 2)
  const outdated = project('four', {}, { typescript: 'npm:@typescript/typescript6@6.0.1' })
  assert.throws(() => checkStacks([first, second, outdated]), /typescript.*two.*four/u)
})

test('rejects ranges, stale manifests and mismatched lockfile versions and alias targets', () => {
  assert.throws(() => checkStacks([project('app', { some: '^3.0.0' })]), /some/u)
  const current = project('app', { renderer: '1.0.0' })
  current.manifest.dependencies = { renderer: '1.1.0' }
  assert.throws(() => checkStacks([current]), /renderer/u)
  const app = project('app', { compiler: 'npm:typescript@7.1.2' })
  app.packages['node_modules/compiler'].version = '7.0.0'
  assert.throws(() => checkStacks([app]), /compiler/u)
  app.packages['node_modules/compiler'] = { name: 'other', version: '7.1.2' }
  assert.throws(() => checkStacks([app]), /compiler/u)
})

test('the local contract needs offline OpenAPI tooling', () => {
  for (const [section, key] of [
    ['devDependencies', '@apidevtools/swagger-parser'],
    ['scripts', 'openapi:check'],
  ]) {
    const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
    delete manifest[section][key]
    assert.throws(
      () => checkWebBaseline({ name: 'site', manifest, has }),
      (error) => error.message.includes(key)
    )
  }
})

test('reports different pinned Node versions', () => {
  const other = { ...project('other', {}), node: '24.0.0' }
  assert.throws(() => checkStacks([project('base', {}), other]), /Node/u)
})

test('the real local gate rejects missing tools, late checks and omitted browser tests', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const project = { name: 'site', manifest, has }
  checkWebBaseline(project)
  const { scripts, devDependencies } = manifest

  for (const tool of ['@vitest/browser-playwright', 'eslint-plugin-import-x', 'eslint-import-resolver-typescript']) {
    const current = devDependencies[tool]
    delete devDependencies[tool]
    assert.throws(
      () => checkWebBaseline(project),
      (error) => error.message.includes(tool)
    )
    devDependencies[tool] = current
  }

  for (const renderer of [
    'react',
    'react-dom',
    '@astrojs/react',
    '@types/react',
    '@types/react-dom',
    '@vitejs/plugin-react',
  ]) {
    const next = { ...manifest, devDependencies: { ...devDependencies, [renderer]: '1.0.0' } }
    assert.throws(() => checkWebBaseline({ ...project, manifest: next }), /native Astro UI/u)
  }

  const axe = devDependencies['@axe-core/playwright']
  delete devDependencies['@axe-core/playwright']
  assert.throws(() => checkWebBaseline(project), /@axe-core\/playwright/u)
  devDependencies['@axe-core/playwright'] = axe
  const check = scripts.check
  scripts.check = check.replace('npm run build && npm run bundle:check', 'npm run bundle:check && npm run build')
  assert.throws(() => checkWebBaseline(project), /bundle:check/u)
  scripts.check = check
  const selection = { ...scripts, 'test:e2e:release': 'playwright test portal-motion.spec' }
  assert.throws(() => checkWebBaseline({ ...project, manifest: { ...manifest, scripts: selection } }), /journeys/u)
  scripts['verify:local'] = 'npm run check'
  assert.throws(() => checkWebBaseline(project), /Playwright/u)
})

test('uses the same ESLint heap limit across sites while retaining the zero-warning gate', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const project = { name: 'site', manifest, has }
  manifest.scripts['lint:code'] = 'eslint . --max-warnings 0'
  assert.throws(() => checkWebBaseline(project), /lint:code/u)
})

test('requires a local database command and a Cloudflare config check before build', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const project = { name: 'site', manifest, has }
  const { scripts } = manifest
  checkWebBaseline(project)
  const migrate = scripts['db:migrate:local']
  delete scripts['db:migrate:local']
  assert.throws(() => checkWebBaseline(project), /db:migrate:local/u)
  scripts['db:migrate:local'] = migrate
  scripts.check = scripts.check.replace('npm run cloudflare:config:check && ', '')
  assert.throws(() => checkWebBaseline(project), /cloudflare:config:check/u)
})

test('rejects partial test suites, empty bundle checks, no coverage and repeated type generation', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const project = { name: 'site', manifest, has }
  checkWebBaseline(project)
  const { scripts } = manifest

  for (const [step, invalid] of [
    ['stats', 'node wrong.mjs'],
    ['verify:wiring', 'node --version'],
    ['verify:project', 'node --version'],
    ['prepare', 'node unrelated.mjs'],
    ['deploy', 'node unsafe.mjs'],
    ['cloudflare:config:check', 'node --version'],
    ['start', 'node wrong.mjs'],
    ['database', 'node wrong.mjs'],
    ['db:migrate:local', 'node wrong.mjs'],
    ['build', 'vite build'],
    ['stack:check', 'node --version'],
    ['typecheck:tooling', 'node --version'],
    ['typecheck:code', 'tsc --noEmit'],
    ['d1:preflight:local', 'node wrong.mjs'],
    ['test:tooling', 'node --test scripts/ci/check-stack.test.mjs'],
    ['bundle:check', 'node --version'],
    ['verify:test', 'npm test'],
    ['test:coverage', 'vitest run'],
    ['test:api', 'vitest run'],
    ['test:node', 'vitest run'],
    ['test:dom', 'vitest run'],
    ['api:contracts:check', 'node --version'],
    ['design-system:check', 'node --version'],
    ['audit:server-boundary:check', 'node --version'],
    ['lint:code', 'eslint .'],
    ['audit:dependencies', 'npm config list'],
    ['secrets:tracked:check', 'git status'],
    ['secrets:worker:check', 'node --version'],
    ['audit:architecture', 'node --version'],
    ['test:e2e:mobile', 'npm test'],
    ['worker:smoke', 'node --version'],
    ['deploy:check', 'node --version'],
    ['db:prune', 'node --version'],
    ['db:backup', 'node --version'],
    ['db:restore:check', 'node --version'],
  ]) {
    const original = scripts[step]
    scripts[step] = invalid
    assert.throws(() => checkWebBaseline(project), new RegExp(step, 'u'))
    scripts[step] = original
  }

  scripts.check = scripts.check.replace('npm run typegen', 'npm run typegen && npm run typegen')
  assert.throws(() => checkWebBaseline(project), /typegen/u)
})

test('compares the shared local checks only when peers are supplied, without exposing file contents', () => {
  const local = { name: 'first', read: (path) => path }
  const peer = { name: 'second', read: (path) => path + (path.includes('d1-restore.mjs') ? 'local-change' : '') }
  const isolated = { name: 'self', read: () => assert.fail('Unexpected comparison') }
  assert.equal(checkWebFiles([isolated]), 0)
  assert.ok(checkWebFiles([local, { ...local, name: 'second' }]) > 0)
  assert.throws(
    () => checkWebFiles([local, peer]),
    (error) => {
      assert.match(error.message, /d1-restore.mjs.*first.*second/u)
      assert.doesNotMatch(error.message, /local-change/u)

      return true
    }
  )
})

test('checks the import rules on all sites and the shared modules on sites that use them', () => {
  const shared = [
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
    'scripts/ai-workflow.mjs',
    'scripts/ci/d1-schema-sql.mjs',
    'src/lib/webauthn-support.ts',
    'src/lib/password-policy.ts',
    'src/i18n/catalog.ts',
    'tests/i18next-catalog.test.ts',
    'tests/login-action.test.ts',
    'src/lib/login-response.ts',
    'tests/login-response.test.ts',
    'src/components/theme-icon.astro',
  ]
  const first = { name: 'first', read: (path) => path, has: (file) => shared.includes(file) }
  const other = { ...first, name: 'other', has: () => false }

  for (const file of [...shared, 'scripts/ci/import-rules.mjs', 'scripts/ci/import-rules.test.mjs']) {
    const peer = { ...first, name: 'peer', read: (path) => path + (path === file ? 'drift' : '') }

    if (shared.includes(file)) {
      assert.ok(checkWebFiles([other, peer]) > 0)
    }

    assert.throws(
      () => checkWebFiles([other, first, peer]),
      (error) => error.message.includes(file)
    )
  }
})

test('compares the SQL tokenizer for every site', () => {
  const local = { name: 'first', read: (path) => path }
  const peer = { name: 'second', read: (path) => (path.endsWith('d1-sql-tokens.mjs') ? 'changed' : path) }
  assert.throws(() => checkWebFiles([local, peer]), /d1-sql-tokens/u)
})

test('checks optional shared files only between sites using the corresponding tool', () => {
  const local = { name: 'site', manifest: { dependencies: {}, devDependencies: {} }, read: (path) => path }

  for (const [section, tool, expected] of [
    ['devDependencies', '@apidevtools/swagger-parser', 'scripts/ci/generate-api-linkset.mjs'],
    ['devDependencies', '@apidevtools/swagger-parser', 'scripts/ci/generate-api-linkset.test.mjs'],
    ['devDependencies', '@apidevtools/swagger-parser', 'scripts/ci/generate-openapi.mjs'],
    ['devDependencies', '@apidevtools/swagger-parser', 'scripts/ci/validate-openapi.mjs'],
    ['dependencies', 'astro', 'scripts/ci/astro-fetch.mjs'],
    ['dependencies', 'astro', 'scripts/ci/astro-source.ts'],
    ['dependencies', 'astro', 'scripts/dev.mjs'],
    ['dependencies', 'astro', 'scripts/dev-worker-inbox.mjs'],
  ]) {
    const manifest = { ...local.manifest, [section]: { [tool]: '1.0.0' } }
    const first = { ...local, name: 'first', manifest }
    const peer = { name: 'peer', manifest, read: (path) => path + (path === expected ? 'changed' : '') }
    assert.ok(checkWebFiles([local, peer]) > 0)
    assert.throws(
      () => checkWebFiles([local, first, peer]),
      (error) => {
        assert.ok(error.message.includes(expected))

        return true
      }
    )
  }
})

test('the native control kit needs no CSS generator, class merger or headless widget library', () => {
  const local = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const packages = { ...local.devDependencies, ...local.dependencies }

  assert.ok(Object.keys(packages).every((name) => !name.startsWith('@fontsource-variable/')))

  for (const name of [
    'husky',
    'lucide-react',
    'zod',
    'tailwindcss',
    '@tailwindcss/vite',
    'tailwind-merge',
    'radix-ui',
    'clsx',
    'class-variance-authority',
  ]) {
    assert.equal(packages[name], undefined, name)
  }

  for (const name of Object.keys(packages)) {
    assert.equal(name.startsWith('@radix-ui/'), false, name)
  }
})

test('checks common tooling and release scripts for drift', () => {
  for (const changed of [
    'static-dom.ts',
    'toast-host.ts',
    'toast-feedback.css',
    'outbound-fetch-ast.mjs',
    'outbound-fetch-ast.test.mjs',
    'cloudflare-release.mjs',
    'd1-preflight.mjs',
    'eslint-typescript.test.mjs',
    'check-test-typecheck-coverage.mjs',
    'browser-project.ts',
    'toast-host.browser.test.ts',
    'consent.browser.test.ts',
    'visit-tracking.browser.test.ts',
    'config/shared-coverage.ts',
    'src/lib/adopted-styles.ts',
    'tests/dom/adopted-styles.browser.test.ts',
    'tests/dom/toast-styles.browser.test.ts',
    'tests/dom/visit-queue.browser.test.ts',
    'tests/visit-data.test.ts',
    'tests/sitemap-xml.test.ts',
    'tests/turnstile-proof.test.ts',
    'scripts/ci/web-workspace.mjs',
    'scripts/ci/database-binding.test.mjs',
    'tests/dom/public-flow.browser.test.ts',
    'config/rate-limit.ts',
    'config/playwright-startup.ts',
    'worker/lib/route-registration.ts',
    'scripts/ci/web-behavior.test.mjs',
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
    'src/middleware-http.server.ts',
    'scripts/ci/generate-api-catalog.mjs',
    'scripts/ci/generate-api-catalog.test.mjs',
    'turnstile.browser.test.ts',
    'theme-preference.browser.test.ts',
    'turnstile-verification.ts',
    'src/lib/input-validation.ts',
    'worker/lib/input-validation.ts',
    'route-path.ts',
    'route-path.test.ts',
    'theme-icon.ts',
    'theme-icon.test.ts',
    'browser-navigation.ts',
    'browser-navigation.browser.test.ts',
    'api-catalog-coverage.test.mjs',
    'input-validation.test.ts',
    'release-steps.mjs',
    'cloudflare-config.mjs',
  ]) {
    const one = { name: 'one', read: (path) => path }
    const two = { name: 'two', read: (path) => path + (path.endsWith(changed) ? 'edited' : '') }
    assert.throws(
      () => checkWebFiles([one, two]),
      (error) => error.message.includes(changed)
    )
  }
})

test('pins npm and compares installation policies without exposing project configuration', () => {
  const local = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const base = project('left', {})
  const peer = project('right', {})
  peer.npm = '1.2.3'
  assert.throws(() => checkStacks([base, peer]), /npm version/u)
  assert.throws(() => checkStacks([{ ...base, npm: 'latest' }]), /npm version/u)
  assert.equal(Object.hasOwn(local, 'packageManager'), false)
  const npm = readFileSync(new URL('../../.npm-version', import.meta.url), 'utf8').trim()
  assert.match(npm, /^\d+\.\d+\.\d+$/u)
  peer.npm = base.npm
  base.manifest.allowScripts = { 'example@1.0.0': true }
  peer.manifest.allowScripts = { example: true }
  assert.throws(() => checkStacks([base, peer]), /install script/u)
  const unpinned = { ...local, allowScripts: { example: true } }
  assert.throws(() => checkWebBaseline({ name: 'site', manifest: unpinned, has }), /install script/u)
  assert.equal(local.allowScripts.fsevents, false)
  const lock = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'))

  for (const name of ['esbuild', 'workerd']) {
    const version = lock.packages['node_modules/' + name].version
    assert.equal(local.allowScripts[name + '@' + version], true)
  }
})

test('compares Turnstile, the menu and the statistics implementation only where adopted', () => {
  const absent = { name: 'absent', read: (path) => path }
  const enabled = {
    ...absent,
    name: 'enabled',
    manifest: { scripts: { stats: 'node report.mjs' } },
    has: (file) =>
      [
        'src/lib/turnstile-script.ts',
        'src/styles/native-controls.css',
        'src/lib/model-context.ts',
        'scripts/cf.mjs',
      ].includes(file),
  }

  for (const file of [
    'src/lib/turnstile-script.ts',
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
    'src/components/ui/dropdown-menu-shortcut.css',
    'src/styles/foundation.css',
    'scripts/cf.mjs',
    'worker/lib/native-router.ts',
    'tests/native-router.test.ts',
    'scripts/ci/database.test.mjs',
    'scripts/ci/check-public.mjs',
    'scripts/ci/preview.mjs',
    'scripts/ci/preview.test.mjs',
    'scripts/ci/publish.test.mjs',
    'scripts/ci/deploy-dry-run.test.mjs',
    'src/lib/consent-state.ts',
    'src/lib/consent-policy.ts',
    'src/lib/model-context.ts',
    'src/lib/visit-tracking.ts',
    'src/lib/visit-data.ts',
    'scripts/visits-report-core.mjs',
    'scripts/ci/visit-core.test.mjs',
    'worker/modules/visit-source.ts',
  ]) {
    const changed = { ...enabled, name: 'changed', read: (path) => path + (path === file ? 'drift' : '') }
    if (
      [
        'src/components/ui/native-button.ts',
        'src/components/ui/native-field.ts',
        'src/components/ui/toast-host.ts',
      ].includes(file)
    ) {
      assert.throws(
        () => checkWebFiles([absent, changed]),
        (error) => error.message.includes(file)
      )
    } else {
      assert.ok(checkWebFiles([absent, changed]) > 0)
    }
    assert.throws(
      () => checkWebFiles([absent, enabled, changed]),
      (error) => error.message.includes(file)
    )
  }
})

test('standalone lint and typecheck keep every check, including application and test types', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const { scripts } = manifest
  const project = { name: 'site', manifest, has }
  assert.equal(scripts.lint, 'npm run typegen && npm run lint:code && npm run format:check')
  assert.equal(scripts.typecheck, 'npm run typegen && npm run typecheck:code && npm run typecheck:tests')

  for (const [step, invalid] of [
    ['format:check', 'node --version'],
    ['typecheck:code', 'npm run typecheck:tooling && node --version'],
    ['typecheck:code', 'npm run typecheck:tooling && astro check'],
    ['typecheck:tests', 'tsc --noEmit'],
  ]) {
    const original = scripts[step]
    scripts[step] = invalid
    assert.throws(() => checkWebBaseline(project), new RegExp(step, 'u'))
    scripts[step] = original
  }

  scripts.check = scripts.check.replace('npm run typecheck:tests && ', '')
  assert.throws(() => checkWebBaseline(project), /typecheck:tests/u)
})

test('requires i18next for web translations and consistent policies for credential sites', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  checkWebBaseline({ name: 'site', manifest, has })
  delete manifest.dependencies.i18next
  assert.throws(() => checkWebBaseline({ name: 'site', manifest, has }), /i18next/u)
  manifest.dependencies.i18next = '27.0.0'
  manifest.dependencies['@simplewebauthn/browser'] = '14.0.0'

  for (const required of ['src/lib/webauthn-support.ts', 'src/lib/password-policy.ts', 'src/lib/login-response.ts']) {
    assert.throws(
      () =>
        checkWebBaseline({
          name: 'site',
          manifest,
          has: (file) => file !== required && (file.startsWith('src/lib/') || has(file)),
        }),
      (error) => error.message.includes(required)
    )
  }
})
