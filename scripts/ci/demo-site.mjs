import { startDemoWorker } from './demo-worker.mjs'

/** The portfolio has public scores and local presence only, with no identity or AI provider. */
export const profile = {
  hostname: '127.0.0.1',
  routes: ['GET /api/scores', 'POST /api/scores', 'GET /api/crowd'],
  bindings({ env }) {
    if (env.CROWD?.type !== 'durable-object' || env.CROWD.exportName !== 'Crowd') {
      throw new Error('Missing local Crowd object')
    }

    return { CROWD: env.CROWD }
  },
}

/** Start the public demo with a local Durable Object and no sign-in. */
export function startDemo(options) {
  return startDemoWorker(options, profile)
}
