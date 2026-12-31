import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { profile } from './site-profile.mjs'

/** Respect custom Git setups. Only replace the previous repository-managed path. */
export function hookDirectory(folder, current) {
  const directory = folder + '.githooks'

  if (current === undefined || current === directory || current === folder + '.husky/_') {
    return directory
  }

  return undefined
}

function configureHooks() {
  const root = new URL(profile.folder ? '../../../' : '../../', import.meta.url)

  if (!existsSync(new URL('.git', root))) {
    return
  }

  const cwd = fileURLToPath(root)
  const key = 'core.hooksPath'
  const result = spawnSync('git', ['config', '--get', key], { cwd, encoding: 'utf8' })

  if (result.status !== 0 && result.status !== 1) {
    throw new Error('Cannot read Git hook configuration', { cause: result.error })
  }

  const current = result.status === 0 ? result.stdout.trimEnd() : undefined
  const directory = hookDirectory(profile.folder, current)

  if (directory && current !== directory) {
    execFileSync('git', ['config', '--local', key, directory], { cwd })
  }
}

if (import.meta.main) {
  configureHooks()
}
