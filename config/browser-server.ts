import { browserPortNumber } from './local-ports.ts'

/** Loopback only for both Vitest and Playwright. */
export const browserHost = '127.0.0.1'
/** A managed server and its browser share this port unless explicitly configured. */
export const defaultBrowserPort = String(browserPortNumber)

/** Require a canonical port so the fixture, preview and browser agree on the origin. */
export function browserPort(raw: string | undefined) {
  const port = Number(raw)

  if (!Number.isInteger(port) || port < 1024 || port > 65535 || String(port) !== raw) {
    throw new Error('Invalid E2E_PORT')
  }

  return port
}
