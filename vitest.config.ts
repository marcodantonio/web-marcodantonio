import { fileURLToPath } from 'node:url'
import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { vitestBase } from './config/vitest-base.ts'

const resolve = { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }

export default defineConfig({
  ...vitestBase,
  test: {
    ...vitestBase.test,
    coverage: {
      ...vitestBase.test.coverage,
      reportsDirectory: 'node_modules/.cache/coverage',
      include: ['src/**/*.{ts,tsx}', 'worker/**/*.ts', 'public/**/*.js'],
      // Full-suite percentages rounded down. Site gains must not mask Worker regressions.
      thresholds: {
        statements: 24,
        branches: 26,
        functions: 24,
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
