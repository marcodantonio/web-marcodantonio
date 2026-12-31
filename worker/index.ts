import { scheduledTime } from './lib/scheduled-time'
import { withRequestId } from './lib/request-id'
import { finishWorkerResponse } from './lib/http-adapters.ts'
import astro from '@astrojs/cloudflare/entrypoints/server'
import { visitStore } from './modules/visit-store'
import { answer } from './api'

export { Crowd } from './modules/crowd'

export default {
  scheduled: async (controller, env) => {
    await visitStore.expire(env, scheduledTime(controller))
  },
  fetch: (request, env, context) =>
    withRequestId(async () => {
      const response = (await answer(request, env, context)) ?? (await astro.fetch(request, env, context))

      return finishWorkerResponse(request, response)
    }),
} satisfies ExportedHandler<Env>
