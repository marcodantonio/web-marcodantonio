import { sharedModules, withSharedThresholds } from '../../config/shared-coverage.ts'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'

// Both native TypeScript and the TS6 API's transitive compiler publish a tsc binary.
export const nativeCompiler = 'node_modules/@typescript/native/bin/tsc'
export const testProjects = ['tsconfig.test.json', 'tsconfig.e2e.json']

/** @param {string} file */
function typecheck(file) {
  return [nativeCompiler, '--noEmit', '-p', file]
}

const sites = new Set(['aircheck-saas', 'ameliepetrillo', 'portfolio', 'web'])

/** Resolve only registered operations. No target, filename or shell command comes from the caller.
 * @param {string} name
 * @param {string} scope
 * @returns {string[][]}
 */
export function checkPlan(name, scope) {
  if (!sites.has(name)) {
    throw new Error('Unknown web package ' + name)
  }

  const dashboard = name === 'aircheck-saas'
  const atelier = name === 'ameliepetrillo'
  const extended = dashboard || atelier

  const files = ['tsconfig.json', 'tsconfig.worker.json']

  if (atelier) {
    files.push('tsconfig.node.json')
  }

  const localMigration = dashboard
    ? ['scripts/ci/d1.mjs', 'migrate', '--target', 'local']
    : atelier
      ? ['scripts/local-database.mjs', 'migrate']
      : ['scripts/cf.mjs']

  /** @type {Record<string, string[][]>} */
  const plans = {
    wiring: dashboard
      ? [['scripts/ci/check-verification-wiring.mjs'], ['scripts/ci/check-public-test-wiring.mjs']]
      : [],
    project: [
      ...(dashboard
        ? [
            ['npm', 'd1:baseline:verify'],
            ['npm', 'dashboard:api:contracts:check'],
          ]
        : []),
      ...(extended ? [['npm', 'ai:orchestrator:test']] : []),
    ],
    docs: [['scripts/ci/check-docs.mjs'], ...(extended ? [['npm', 'ai:check']] : [])],
    types: files.map(typecheck),
    'types-tooling': [typecheck('tsconfig.tooling.json')],
    'types-tests': [...testProjects.map(typecheck), ['scripts/ci/check-test-typecheck-coverage.mjs']],
    server: [
      ['scripts/ci/source-boundaries.mjs', 'server'],
      ...(extended ? [['scripts/audit-server-boundary.mjs', ...(dashboard ? ['--check'] : [])]] : []),
    ],
    ui: [['scripts/ci/source-boundaries.mjs', 'ui'], ...(extended ? [['scripts/ci/check-design-system.mjs']] : [])],
    'migrate-local': [localMigration],
  }

  if (!Object.hasOwn(plans, scope)) {
    throw new Error('Unknown local operation ' + scope)
  }

  return plans[scope]
}

const coveragePath = 'scripts/ci/coverage-policy.json'

/** Compare local changes with the published policy without fetching during verification. */
function publishedMinimums() {
  const ref = 'refs/remotes/origin/main'
  const result = spawnSync('git', ['show-ref', '--verify', '--quiet', ref])

  if (result.status === 1) {
    return undefined
  }

  if (result.status !== 0) {
    throw new Error('Cannot read the coverage reference')
  }

  const source = execFileSync('git', ['show', ref + ':./' + coveragePath], { encoding: 'utf8' })

  return JSON.parse(source).coverage.thresholds
}

const metrics = ['statements', 'branches', 'functions', 'lines']

/** Ratchet each limit of the policy independently. Shared files require every executable path.
 * A site can enforce Worker limits only and report its aggregate coverage.
 * @param {Record<string, unknown> | undefined} thresholds
 * @param {Record<string, unknown>} [minimums]
 */
export function requireCoverage(
  thresholds,
  minimums = JSON.parse(readFileSync(coveragePath, 'utf8')).coverage.thresholds
) {
  const scopes = Object.keys(minimums).filter((key) => !metrics.includes(key))
  const global = metrics.some((metric) => Object.hasOwn(minimums, metric)) ? ['global'] : []

  for (const scope of new Set([...global, 'worker/**/*.ts', ...scopes, ...sharedModules])) {
    const limits = scope === 'global' ? thresholds : thresholds?.[scope]

    for (const metric of metrics) {
      const value = limits && typeof limits === 'object' ? Reflect.get(limits, metric) : undefined

      const previous = scope === 'global' ? minimums : minimums[scope]
      const floor = sharedModules.includes(scope)
        ? 100
        : previous && typeof previous === 'object'
          ? Reflect.get(previous, metric)
          : undefined

      if (!Number.isFinite(floor) || floor <= 0 || !Number.isFinite(value) || value < floor || value > 100) {
        throw new Error('Invalid coverage threshold for ' + scope + ' ' + metric)
      }
    }
  }
}

/** Keep the browser journeys after local checks in every push hook.
 * @param {string} name
 * @param {Record<string, string>} scripts
 * @param {string} hook
 */
export function verifyWiring(name, scripts, hook) {
  const command = name === 'web' ? 'cd web && npm run verify:local' : 'npm run verify:local'

  const journeys = Object.hasOwn(scripts, 'test:e2e:release') ? 'test:e2e:release' : 'test:e2e'

  if (
    scripts['verify:local'] !== 'npm run check && npm run ' + journeys ||
    hook.trimEnd().split('\n').at(-1)?.trim() !== command
  ) {
    throw new Error('Expected the complete local verification sequence')
  }
}

if (import.meta.main) {
  if (process.argv.length !== 3) {
    throw new Error('The local operation takes no arguments')
  }

  const scope = process.argv[2]
  const { name, scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
  const tasks = checkPlan(name, scope)

  if (scope === 'wiring') {
    verifyWiring(name, scripts, readFileSync('.githooks/pre-push', 'utf8'))
  }

  if (scope === 'project') {
    const policy = JSON.parse(readFileSync('scripts/ci/coverage-policy.json', 'utf8'))
    requireCoverage(withSharedThresholds(policy.coverage.thresholds), publishedMinimums())
  }

  for (const [command, ...args] of tasks) {
    if (command === 'npm') {
      execFileSync('npm', ['run', ...args], { stdio: 'inherit' })
    } else {
      execFileSync(process.execPath, [command, ...args], { stdio: 'inherit' })
    }
  }
}
