import type { FullConfig } from '@playwright/test'
import { browserHost, browserPort } from './browser-server.ts'

/** Playwright cleans its output directory on startup. Only workers from this run may share it. */
export function browserOutput(port: number, env: NodeJS.ProcessEnv) {
  const id = (env['E2E_RUN_ID'] ??= crypto.randomUUID())

  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id)) {
    throw new Error('Invalid E2E_RUN_ID')
  }

  return '.playwright/' + browserPort(String(port)) + '/' + id
}

/** Inherit only the tools and OS paths needed by a local server, never provider credentials. */
export function serverEnvironment(source: NodeJS.ProcessEnv) {
  const clean: NodeJS.ProcessEnv = { ASTRO_TELEMETRY_DISABLED: '1', CF_SEND_TELEMETRY: 'false' }

  for (const key of ['PATH', 'HOME', 'TMPDIR', 'TMP', 'TEMP', 'LANG', 'LC_ALL', 'TZ', 'SystemRoot', 'USERPROFILE']) {
    const value = source[key]

    if (value !== undefined) {
      clean[key] = value
    }
  }

  return clean
}

/** A listening socket, login redirect or rendered error page alone does not establish readiness. */
export async function checkEndpoint(address: string, kind: 'html' | 'health' | 'atelier', request = fetch) {
  const url = new URL(address)

  if (url.protocol !== 'http:' || url.hostname !== browserHost || !url.port || url.username || url.password) {
    throw new Error('Expected a local loopback server')
  }

  browserPort(url.port)
  const response = await request(url, { redirect: 'error', signal: AbortSignal.timeout(5_000) })
  const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
  const failure = new Error('Local server is not ready at ' + url.pathname)

  if (response.status !== 200 || type !== (kind === 'html' ? 'text/html' : 'application/json')) {
    await response.body?.cancel()
    throw failure
  }

  if (kind === 'html') {
    if (!(await response.text()).trim()) {
      throw failure
    }
  } else {
    const body: unknown = await response.json()

    const key = kind === 'atelier' ? 'success' : 'ok'

    if (!body || typeof body !== 'object' || Reflect.get(body, key) !== true) {
      throw failure
    }
  }
}

/** Playwright accepts some HTTP errors as available. Require the actual public document. */
export default async function verifyPreview({ webServer }: FullConfig) {
  if (!webServer?.url) {
    throw new Error('Missing local preview URL')
  }

  await checkEndpoint(webServer.url, 'html')
}
