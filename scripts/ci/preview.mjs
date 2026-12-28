import { cloudflare } from '@cloudflare/vite-plugin'
import process from 'node:process'
import { preview } from 'vite'
import { browserHost, browserPort } from '../../config/browser-server.ts'

/**
 * Serve the same prebuilt Worker and static assets as the Astro adapter.
 * Browser tests never read .env or .dev.vars, or reuse the local D1 database.
 * @param {string | undefined} rawPort
 */
export function previewConfig(rawPort) {
  const port = browserPort(rawPort)

  return /** @satisfies {import('vite').InlineConfig} */ ({
    configFile: false,
    envDir: false,
    appType: 'mpa',
    build: { outDir: '.cloudflare/output/v1/workers/default/assets' },
    preview: { host: browserHost, port, strictPort: true },
    plugins: [
      cloudflare({
        persistState: false,
        remoteBindings: false,
        inspectorPort: false,
        types: { generate: false },
        viteEnvironment: { name: 'ssr' },
      }),
    ],
  })
}

if (import.meta.main) {
  const server = await preview(previewConfig(process.env.E2E_PORT))

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => void server.close())
  }
}
