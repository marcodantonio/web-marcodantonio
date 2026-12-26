import { fileURLToPath } from 'node:url'
import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

const resolve = { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }

export default defineConfig({
  envDir: false,
  test: {
    allowOnly: false,
    coverage: {
      provider: 'istanbul',
      include: ['src/**/*.{ts,tsx}', 'worker/**/*.ts', 'public/**/*.js'],
      reportsDirectory: 'node_modules/.cache/coverage',
      reporter: ['text-summary', 'json-summary', 'lcov', 'cobertura'],
      // Full-suite percentages rounded down. Site gains must not mask Worker regressions.
      thresholds: {
        statements: 23,
        branches: 25,
        functions: 23,
        lines: 22,
        'worker/**/*.ts': { statements: 100, branches: 100, functions: 100, lines: 100 },
      },
    },
    projects: [
      {
        resolve,
        extends: true,
        plugins: [
          cloudflareTest({
            main: './worker/api.ts',
            config: true,
            remoteBindings: false,
            miniflare: {
              bindings: {
                RESEND_API_KEY: crypto.randomUUID(),
                TURNSTILE_SECRET_KEY: crypto.randomUUID(),
              },
            },
          }),
        ],
        test: { name: 'worker', include: ['tests/api.test.ts'] },
      },
      { extends: true, resolve, test: { name: 'site', include: ['tests/*.test.ts'], exclude: ['tests/api.test.ts'] } },
    ],
  },
})
