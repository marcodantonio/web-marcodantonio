import { randomUUID } from 'node:crypto'
import process from 'node:process'
import * as site from '../worker/lib/inbox-site.ts'

/** Enforce the site's private loopback port before either listener starts. */
export function inboxPort(workerPort, relayPort = process.env.MAIL_INBOX_PORT) {
  const { inboxUrl } = site
  const { port } = new URL(inboxUrl)
  const expected = Number(port)

  if (
    inboxUrl !== `http://127.0.0.1:${port}/send-email` ||
    !expected ||
    (relayPort !== undefined && String(relayPort) !== port) ||
    workerPort === expected
  ) {
    throw new Error(`Local inbox requires port ${expected} separate from the Worker`)
  }

  return expected
}

/** Reject values that HTTP would normalize or refuse. Never include a credential in an error. */
export function inboxToken(value) {
  if (value === undefined) {
    throw new Error('Separate inbox startup requires MAIL_INBOX_TOKEN')
  }

  if (!/^[\x20-\x7e]+$/u.test(value) || value.trim() !== value) {
    throw new Error('Invalid local inbox token')
  }

  return value
}

/** Resolve only after the inbox is listening. Give the launcher one cleanup action. */
export async function openDevelopmentInbox(workerPort) {
  inboxPort(workerPort)
  process.env.MAIL_INBOX_TOKEN = inboxToken(process.env.MAIL_INBOX_TOKEN ?? randomUUID())
  const { server } = await import('./mail-inbox.mjs')

  return () => {
    server.close()
    server.closeAllConnections()
  }
}
