import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { checkStacks, checkWebBaseline, checkWebFiles } from './check-stack.mjs'
import { siteFiles, siteGroups } from './site-files.mjs'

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

/** A site that holds the given files. The content defaults to the path. */
const site = (name, files, changes = {}) => ({
  name,
  files: () => files,
  has: (file) => files.includes(file),
  read: (file) => changes[file] ?? file,
})

test('a path used by two sites must match, without a list of the common files', () => {
  const file = 'worker/lib/new-module.ts'
  const alone = site('alone', ['src/lib/other.ts'])
  const local = site('local', [file])
  assert.equal(checkWebFiles([local]), 0)
  assert.equal(checkWebFiles([alone, local]), 0)
  assert.equal(checkWebFiles([alone, local, site('peer', [file])]), 1)
  assert.throws(
    () => checkWebFiles([alone, local, site('peer', [file], { [file]: 'local-change' })]),
    (error) => {
      assert.match(error.message, /new-module\.ts.*local.*peer/u)
      assert.doesNotMatch(error.message, /local-change/u)

      return true
    }
  )
})

test('only declared site files may differ, and the deploy files still match where the command is the same', () => {
  const files = ['src/site.ts', 'README.md', 'scripts/dev-site.mjs']
  const changes = Object.fromEntries(files.map((file) => [file, 'site value']))
  assert.equal(checkWebFiles([site('one', files), site('two', files, changes)]), 0)
  const deploying = [...files, 'config/demo-worker.mjs']
  assert.throws(
    () => checkWebFiles([site('one', deploying), site('two', deploying, changes)]),
    /dev-site\.mjs differs/u
  )
  assert.ok(siteGroups.every(({ files }) => files.every((file) => siteFiles.has(file))))
})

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
