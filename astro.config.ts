import cloudflare from '@astrojs/cloudflare'
import react from '@astrojs/react'
import type { AstroIntegration } from 'astro'
import { defineConfig } from 'astro/config'
import { SITE_URL } from './src/site.ts'

/** Every page is a static file. The Worker answers only what changes with the request. */
const staticPages: AstroIntegration = {
  name: 'static-pages',
  hooks: {
    'astro:route:setup': ({ route }) => {
      route.prerender = true
    },
  },
}

export default defineConfig({
  site: SITE_URL,
  devToolbar: { enabled: false },
  // The build keeps the Worker of "worker/index.ts" only with this value.
  output: 'server',
  adapter: cloudflare({
    imageService: 'passthrough',
    // The pages need nothing from Cloudflare, so the build does not start its server.
    prerenderEnvironment: 'node',
    // The model of the chat runs only online and needs a Cloudflare login: "npm run dev:chat".
    remoteBindings: process.env.CHAT === '1',
  }),
  session: false,
  // The addresses have no slash at the end: "/en/explore" is the file "en/explore.html".
  build: { format: 'file' },
  trailingSlash: 'never',
  server: { port: 3000 },
  vite: {
    // Safari still wants its own name for "user-select". Without a list of browsers, Astro does not add it.
    build: { cssTarget: ['safari18', 'ios18', 'chrome125', 'firefox128'] },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                // Keep Three's core separate from the lazily imported WebGL renderer.
                groups: [{ name: 'three-core', test: /\/three\/build\/three\.core\.js$/ }],
              },
            },
          },
        },
      },
    },
  },
  integrations: [react(), staticPages],
})
