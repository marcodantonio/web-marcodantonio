import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import react from '@astrojs/react'
import { createAstroConfig } from './config/astro-base.ts'
import { SITE_URL } from './src/site.ts'

export default createAstroConfig({
  site: SITE_URL,
  // Cloudflare excludes config dependencies from Vite. Only this public module is shared with the browser.
  vite: {
    plugins: [
      {
        name: 'public-identity',
        apply: 'serve',
        load(id) {
          const identity = fileURLToPath(new URL('./src/site-identity.ts', import.meta.url))

          return id === identity ? readFile(identity, 'utf8') : undefined
        },
      },
    ],
  },
  worker: {
    // The pages need nothing from Cloudflare, so the build does not start its server.
    prerenderEnvironment: 'node',
    // The model of the chat runs only online and needs a Cloudflare login: "npm run dev:chat".
    remoteBindings: process.env.CHAT === '1',
  },
  // The addresses have no slash at the end: "/en/explore" is the file "en/explore.html".
  build: { format: 'file' },
  trailingSlash: 'never',
  integrations: [react()],
})
