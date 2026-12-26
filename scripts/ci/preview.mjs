import { cloudflare } from '@cloudflare/vite-plugin'
import process from 'node:process'
import { preview } from 'vite'

/**
 * Serve the same prebuilt Worker and static assets as the Astro adapter.
 * Browser tests never read .env or .dev.vars, or reuse the local D1 database.
 * @param {string | undefined} rawPort
 */
export function previewConfig(rawPort) {
  const port = Number(rawPort)

  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error('Invalid E2E_PORT')
  }

  return /** @satisfies {import('vite').InlineConfig} */ ({
    configFile: false,
    envDir: false,
    appType: 'mpa',
    build: { outDir: '.cloudflare/output/v1/workers/default/assets' },
    preview: { host: '127.0.0.1', port, strictPort: true },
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
