import type { ViteUserConfig } from 'vitest/config'

/** Keep local environment files out of every test project and report coverage consistently. */
export const vitestBase = {
  envDir: false,
  test: {
    allowOnly: false,
    coverage: {
      provider: 'istanbul',
      reporter: ['text-summary', 'json-summary', 'json', 'lcov', 'cobertura'],
    },
  },
} satisfies ViteUserConfig
