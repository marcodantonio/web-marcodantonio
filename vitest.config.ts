import { fileURLToPath } from 'node:url'
import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'
import { vitestBase } from './config/vitest-base.ts'

const resolve = { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } }

export default defineConfig({
  ...vitestBase,
  test: {
    ...vitestBase.test,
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
