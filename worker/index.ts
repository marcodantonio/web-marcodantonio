import astro from '@astrojs/cloudflare/entrypoints/server'
import { expireVisits } from './modules/visits'
import { answer } from './api'

export { Crowd } from './modules/crowd'

export default {
  scheduled: (controller, env) => expireVisits(env.VISITS, controller.scheduledTime),
  fetch: async (request, env, context) => (await answer(request, env, context)) ?? astro.fetch(request, env, context),
} satisfies ExportedHandler<Env>
