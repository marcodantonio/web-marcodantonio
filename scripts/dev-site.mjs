import { execFileSync } from 'node:child_process'
import process from 'node:process'
import { developmentPort } from '../config/local-ports.ts'

/** Serve only on the local interface expected by this site's authentication flow. */
export const host = 'localhost'
/** Keep the documented local origin when no explicit port is supplied. */
export const defaultPort = developmentPort
/** Disposable databases use a separate mail environment. */
export const isolated = false

/**
 * Apply site-specific setup before Astro reads the Worker bindings.
 * @returns {Promise<import('astro').AstroInlineConfig>}
 */
export async function configureDevelopment() {
  // Resolve and migrate the local binding in a process without mailbox credentials.
  const env = { ...process.env }
  delete env.DEV_INBOX_LAUNCH
  delete env.MAIL_INBOX_TOKEN
  execFileSync(process.execPath, ['scripts/local-database.mjs', 'migrate'], { env, stdio: 'inherit' })

  return {}
}
