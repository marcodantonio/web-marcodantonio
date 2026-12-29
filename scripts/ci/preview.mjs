import { cloudflare } from '@cloudflare/vite-plugin'
import { mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { serverEnvironment } from '../../config/playwright-startup.ts'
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
  const settings = previewConfig(process.env.E2E_PORT)
  const { site } = await import('../../config/playwright-site.ts')
  const webServer = site.options.webServer

  if (!webServer || Array.isArray(webServer)) {
    throw new Error('Missing local preview configuration')
  }

  const state = mkdtempDisposableSync(join(tmpdir(), 'web-preview-'))
  process.once('exit', () => state.remove())
  process.env = {
    ...serverEnvironment(process.env),
    ...webServer.env,
    MINIFLARE_REGISTRY_PATH: join(state.path, 'registry'),
  }

  const server = await preview({ ...settings, cacheDir: join(state.path, 'vite-cache') })

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => void server.close())
  }
}
