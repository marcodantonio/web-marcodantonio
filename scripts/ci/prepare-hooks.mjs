import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Respect custom Git setups. Only replace the previous repository-managed path. */
export function hookDirectory(site, current) {
  const prefix = site === 'web' ? 'web/' : ''
  const directory = prefix + '.githooks'

  if (current === undefined || current === directory || current === prefix + '.husky/_') {
    return directory
  }

  return undefined
}

function configureHooks() {
  const { name } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))
  const root = new URL(name === 'web' ? '../../../' : '../../', import.meta.url)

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
  const directory = hookDirectory(name, current)

  if (directory && current !== directory) {
    execFileSync('git', ['config', '--local', key, directory], { cwd })
  }
}

if (import.meta.main) {
  configureHooks()
}
