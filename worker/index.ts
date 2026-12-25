import astro from '@astrojs/cloudflare/entrypoints/server'
import { answer } from './api'

export { Crowd } from './modules/crowd'

export default {
  fetch: async (request, env, context) => (await answer(request, env)) ?? astro.fetch(request, env, context),
} satisfies ExportedHandler<Env>
