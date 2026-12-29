import { cpSync, lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { database } from '../cf.mjs'
import { runCf } from './cf-command.mjs'
import { d1MigrationArgs } from './d1-migrations.mjs'

import { serveDemo } from '../../config/demo-worker.mjs'

/** Pin the CLI and the local Worker to the same disposable D1 directory. */
export function migrationPlan(id, state) {
  const persistTo = join(state, 'persist')

  return { persistTo, args: d1MigrationArgs(id, 'local', persistTo) }
}

function copyBuild(state) {
  const output = '.cloudflare/output/v1/workers/default'
  const { manifest } = JSON.parse(readFileSync(join(output, 'worker.config.json'), 'utf8'))
  const entry = manifest?.mainModule

  if (
    typeof entry !== 'string' ||
    !/^[\w.-]+\.m?js$/u.test(entry) ||
    !lstatSync(join(output, 'bundle', entry)).isFile()
  ) {
    throw new Error('Invalid local Worker build')
  }

  const assets = join(state, 'assets')
  const bundle = join(state, 'bundle')
  cpSync(join(output, 'bundle'), bundle, { recursive: true })
  cpSync(join(output, 'assets'), assets, { recursive: true })

  return { assets, bundle, entrypoint: join(bundle, entry) }
}

/** Start the compiled site with local bindings and no development credentials or file watchers. */
export function startDemoWorker({ host, port, origin, state }, profile) {
  if (host !== '127.0.0.1' || origin !== 'http://' + profile.hostname + ':' + port) {
    throw new Error('Invalid loopback address')
  }

  const { assets, bundle, entrypoint } = copyBuild(state)
  const { args, persistTo } = migrationPlan(database, state)
  runCf(args)

  return serveDemo({ host, port, profile, origin, state, persistTo, assets, bundle, entrypoint })
}
