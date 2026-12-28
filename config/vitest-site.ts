import { fileURLToPath } from 'node:url'
import type { SiteTests } from './vitest-base.ts'

const resolve = { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } }

/** All three projects resolve site imports. Only browser components need React transforms. */
export const site: SiteTests = {
  node: { resolve },
  worker: { resolve },
  browser: {
    vite: {
      resolve: { ...resolve, dedupe: ['react', 'react-dom'] },
      oxc: { jsx: { runtime: 'automatic' } },
    },
  },
}

const bindings = { TURNSTILE_SECRET_KEY: crypto.randomUUID() }

/** Exercise the configured Worker without inheriting developer credentials. */
export function workerOptions() {
  return {
    main: './worker/api.ts',
    miniflare: { bindings: { ...bindings } },
  }
}
