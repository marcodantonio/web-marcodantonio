import process from 'node:process'
import { releaseSite } from './deploy-site.mjs'
import { executeRelease, publish } from './publish.mjs'

export { publish }

/** Explicit programmatic release. Synchronous sites still report failures to the caller immediately. */
export function deploy(target, ...extra) {
  if (extra.length > 0) {
    throw new Error('Unexpected deployment arguments')
  }

  return executeRelease({ target, dryRun: false }, releaseSite)
}

if (import.meta.main) {
  try {
    await publish(process.argv.slice(2), releaseSite)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Deployment failed')
    process.exitCode = 1
  }
}
