import { sourceAlias, type SiteTests } from './vitest-base.ts'

/** All suites inherit the common source alias. */
export const site: SiteTests = {
  vite: { resolve: { alias: sourceAlias } },
}

const bindings = { TURNSTILE_SECRET_KEY: crypto.randomUUID() }

/** Exercise the configured Worker without inheriting developer credentials. */
export function workerOptions() {
  return {
    main: './worker/api.ts',
    miniflare: { bindings: { ...bindings } },
  }
}
