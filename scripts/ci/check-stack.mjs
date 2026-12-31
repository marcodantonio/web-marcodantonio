import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { isDeepStrictEqual } from 'node:util'
import { siteGroups, siteFiles } from './site-files.mjs'
import { checkStructure, projectRoots } from './web-workspace.mjs'

/**
 * @typedef {Record<string, string>} Versions
 * @typedef {{ name?: string, dependencies?: Versions, devDependencies?: Versions, scripts?: Versions, allowScripts?: Record<string, boolean> }} Manifest
 * @typedef {Manifest & { version?: string }} LockEntry
 * @typedef {{ name: string, node: string, npm: string, manifest: Manifest, packages: Record<string, LockEntry>, read: (file: string) => string, has: (file: string) => boolean, files: () => string[] }} Project
 */

/** @param {string} directory @returns {Project} */
function loadProject(directory) {
  /** @param {string} file */
  const read = (file) => readFileSync(resolve(directory, file), 'utf8')

  return {
    name: resolve(directory),
    read,
    has: (file) => existsSync(resolve(directory, file)),
    files: () =>
      execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
        cwd: directory,
        encoding: 'utf8',
      })
        .split('\n')
        .filter((file) => file && existsSync(resolve(directory, file))),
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

const sources = /^(?:config|scripts|src|tests|worker)\//u

/**
 * A path used by two or more sites holds the same bytes in each of them, unless it is declared as a site file.
 * A new common file needs no registration. A build of one site compares nothing.
 * @param {Pick<Project, 'name' | 'read' | 'has' | 'files'>[]} projects
 */
export function checkWebFiles(projects) {
  /** @type {Map<string, Pick<Project, 'name' | 'read'>[]>} */
  const owners = new Map()

  for (const project of projects) {
    for (const file of project.files()) {
      const applies = siteFiles.has(file)
        ? siteGroups.some(({ marker, present, files }) => files.includes(file) && project.has(marker) === present)
        : sources.test(file)

      if (applies) {
        owners.set(file, [...(owners.get(file) ?? []), project])
      }
    }
  }

  let count = 0

  for (const [file, [first, ...peers]] of owners) {
    const changed = peers.find((peer) => peer.read(file) !== first.read(file))

    if (changed) {
      throw new Error(`${file} differs between ${first.name} and ${changed.name}`)
    }

    count += Number(peers.length > 0)
  }

  return count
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
