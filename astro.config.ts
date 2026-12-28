import react from '@astrojs/react'
import { createAstroConfig } from './config/astro-base.ts'
import { developmentPort } from './config/local-ports.ts'
import { SITE_URL } from './src/site.ts'

export default createAstroConfig({
  site: SITE_URL,
  worker: {
    // The pages need nothing from Cloudflare, so the build does not start its server.
    prerenderEnvironment: 'node',
    // The model of the chat runs only online and needs a Cloudflare login: "npm run dev:chat".
    remoteBindings: process.env.CHAT === '1',
  },
  // The addresses have no slash at the end: "/en/explore" is the file "en/explore.html".
  build: { format: 'file' },
  trailingSlash: 'never',
  server: { port: developmentPort },
  integrations: [react()],
})
