import process from 'node:process'
import { developmentPort } from './ci/web-options.mjs'
import { openDevelopmentInbox } from './dev-inbox.mjs'
import { configureDevelopment, defaultPort, host, isolated } from './dev-site.mjs'

const port = developmentPort() ?? defaultPort
const closeInbox = import.meta.main && !isolated ? await openDevelopmentInbox(port) : undefined

try {
  const options = await configureDevelopment(port)

  if (closeInbox) {
    process.env.DEV_INBOX_LAUNCH = '1'
  }

  const { dev } = await import('astro')
  const server = await dev({
    ...options,
    server: { ...options.server, host, port },
    vite: { ...options.vite, server: { ...options.vite?.server, strictPort: true } },
  })
  let stopping = false

  /** @param {number} code */
  async function stop(code) {
    if (stopping) {
      return
    }

    stopping = true
    process.exitCode = code

    try {
      await server.stop()
    } finally {
      closeInbox?.()
    }
  }

  process.once('SIGINT', () => void stop(130))
  process.once('SIGTERM', () => void stop(143))
} catch (error) {
  closeInbox?.()
  throw error
}
