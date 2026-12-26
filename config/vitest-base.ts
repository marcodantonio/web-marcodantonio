import { createRequire } from 'node:module'
import type { ViteUserConfig } from 'vitest/config'

const policy: typeof import('../scripts/ci/coverage-policy.json') = createRequire(import.meta.url)(
  '../scripts/ci/coverage-policy.json'
)

if (!policy.coverage?.include.length || (!('thresholds' in policy.coverage) && !policy.gates.length)) {
  throw new Error('Coverage requires source patterns and thresholds or external gates')
}

/** Keep local environment files out of every test project and report coverage consistently. */
export const vitestBase = {
  envDir: false,
  test: {
    allowOnly: false,
    coverage: {
      ...policy.coverage,
      reportsDirectory: 'node_modules/.cache/coverage',
      provider: 'istanbul',
      reporter: ['text-summary', 'json-summary', 'json', 'lcov', 'cobertura'],
    },
  },
} satisfies ViteUserConfig
