import { mkdtempDisposableSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { browserHost, browserPort, defaultBrowserPort } from '../../config/browser-server.ts'
import { serverEnvironment } from '../../config/playwright-startup.ts'

/** Only the local port is configurable. The demo never accepts a database or remote target. */
export function demoOptions(args) {
  const { values } = parseArgs({ args, options: { port: { type: 'string', multiple: true } } })

  if (values.port && values.port.length !== 1) {
    throw new Error('Specify the demo port only once')
  }

  return { host: browserHost, port: browserPort(values.port?.[0] ?? String(Number(defaultBrowserPort) + 10_000)) }
}

/** A site can need the localhost hostname, while the actual listener always binds to IPv4 loopback. */
export function demoOrigin({ host, port }, hostname = host) {
  if (host !== browserHost || (hostname !== browserHost && hostname !== 'localhost')) {
    throw new Error('Demo requires loopback')
  }

  return 'http://' + hostname + ':' + browserPort(String(port))
}

/** Seed a new private directory on each invocation, even when two demos run concurrently. */
export async function withDemoState(run) {
  const state = mkdtempDisposableSync(join(tmpdir(), 'web-demo-'))

  try {
    await run(state.path)
  } finally {
    state.remove()
  }
}

if (import.meta.main) {
  const options = demoOptions(process.argv.slice(2))
  const stop = new AbortController()
  const shutdown = () => stop.abort()
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)

  await withDemoState(async (state) => {
    process.env = {
      ...serverEnvironment(process.env),
      MINIFLARE_REGISTRY_PATH: join(state, 'registry'),
      PUBLIC_APP_URL: demoOrigin(options),
    }

    const site = await import('./demo-site.mjs')
    const origin = demoOrigin(options, site.profile?.hostname)
    process.env.PUBLIC_APP_URL = origin
    const close = await site.startDemo({ ...options, origin, state })

    try {
      if (!stop.signal.aborted) {
        console.log('Local demo ' + origin)
        await new Promise((resolve) => stop.signal.addEventListener('abort', resolve, { once: true }))
      }
    } finally {
      await close()
    }
  })
}
