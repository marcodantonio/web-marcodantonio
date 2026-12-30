import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import type { UserWorkspaceConfig, ViteUserConfig } from 'vitest/config'
import { parseCLI, type BrowserConfigOptions } from 'vitest/node'
import { withSharedThresholds } from './shared-coverage.ts'

const policy: typeof import('../scripts/ci/coverage-policy.json') = createRequire(import.meta.url)(
  '../scripts/ci/coverage-policy.json'
)

if (!policy.coverage?.include.length || !policy.coverage.thresholds) {
  throw new Error('Coverage requires source patterns and thresholds')
}

/** Only a file, test name or project selection can opt out of full-suite thresholds. */
export function coverageForRun(args: string[]) {
  const coverage = { ...policy.coverage, thresholds: withSharedThresholds(policy.coverage.thresholds) }

  if (args[0] !== 'run' || !args.includes('--coverage')) {
    return coverage
  }

  // Let Vitest distinguish positional filters from option values such as reporter names.
  const { filter, options } = parseCLI(['vitest', ...args])
  const roots = new Set([resolve('.'), resolve('tests')])
  const fileSubset = filter.length > 0 && filter.every((file) => !roots.has(resolve(file)))
  const projects = new Set(policy.suites.map((suite) => suite.project))
  const selected = new Set([options.project ?? []].flat())
  const projectSubset =
    selected.size > 0 && selected.size < projects.size && [...selected].every((name) => projects.has(name))
  const { thresholds, ...sources } = coverage

  // A match-all expression still runs the entire suite.
  const pattern = options.testNamePattern
  const source = pattern instanceof RegExp ? pattern.source : pattern
  const nameSubset = source && !['.*', '^', '$', '(?:)'].includes(source)

  return thresholds && (fileSubset || nameSubset || projectSubset) ? sources : coverage
}

/** Keep local environment files out of every test project and report coverage consistently. */
export const vitestBase = {
  envDir: false,
  test: {
    allowOnly: false,
    environment: 'node',
    isolate: true,
    coverage: {
      ...coverageForRun(process.argv.slice(2)),
      reportOnFailure: true,
      reportsDirectory: 'node_modules/.cache/coverage',
      provider: 'istanbul',
      reporter: ['text-summary', 'json-summary', 'json', 'lcov', 'cobertura'],
    },
  },
} satisfies ViteUserConfig

/** Keep component rendering and the JSX runtime on one React instance in Chrome. */
export function reactBrowserVite(alias: Record<string, string>) {
  return {
    resolve: { alias, dedupe: ['react', 'react-dom'] },
    oxc: { jsx: { runtime: 'automatic' as const } },
  }
}

type ProjectOptions = Pick<UserWorkspaceConfig, 'resolve'> & {
  test?: Pick<NonNullable<UserWorkspaceConfig['test']>, 'setupFiles' | 'testTimeout' | 'css' | 'deps'>
}

/** Site overrides cannot replace the shared projects, their file selection or the coverage policy. */
export type SiteTests = {
  vite?: Pick<ViteUserConfig, 'cacheDir' | 'resolve'>
  test?: Pick<NonNullable<ViteUserConfig['test']>, 'fileParallelism' | 'silent' | 'testTimeout' | 'maxWorkers'>
  node?: ProjectOptions
  worker?: ProjectOptions
  browser?: {
    vite?: Pick<UserWorkspaceConfig, 'resolve' | 'oxc' | 'optimizeDeps'>
    commands?: BrowserConfigOptions['commands']
    setupFiles?: string[]
  }
}

/**
 * The reporter uses the first matching suite. Earlier projects therefore take
 * precedence over a broader pattern. A subset such as Ops is counted within
 * the final Node pattern, without scheduling a second project.
 */
export function projectFiles(project: 'node' | 'worker' | 'chrome'): { include: [string]; exclude: string[] } {
  const { suites } = policy
  const index = suites.map((suite) => suite.project).lastIndexOf(project)
  const suite = suites[index]

  if (!suite?.pattern || suite.worker !== (project === 'worker')) {
    throw new Error('Missing or inconsistent coverage suite for ' + project)
  }

  const previous = suites.slice(0, index).filter((entry) => entry.project !== project)

  return { include: [suite.pattern], exclude: ['tests/e2e/**', ...previous.map((entry) => entry.pattern)] }
}
