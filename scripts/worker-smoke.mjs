#!/usr/bin/env node
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { runCf } from './ci/cf-command.mjs'

const { values } = parseArgs({ options: { build: { type: 'boolean' } } })
const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
// A site can replace the verification output with the production build before its bundle check.
const production = values.build || Object.hasOwn(scripts, 'prebundle:check')
const mode = ['--mode', production ? 'production' : 'verification']
// A dry run must work without the operator's login or API credentials.
const home = mkdtempSync(join(tmpdir(), 'worker-smoke-'))
/** @type {NodeJS.ProcessEnv} */
const env = { ...process.env, CI: '1', HOME: home, XDG_CONFIG_HOME: home }

for (const name of Object.keys(env)) {
  if (/^(?:CLOUDFLARE|CF)_(?:API_|ACCOUNT_|ACCESS_|AUTH_)/u.test(name)) {
    delete env[name]
  }
}

try {
  if (values.build) {
    runCf(['build', ...mode], { label: 'Worker build', env, stdio: 'inherit' })
  }

  runCf(['deploy', '--prebuilt', '--dry-run', ...mode], { label: 'Worker deploy check', env })
  console.log('Worker bundle passed the offline deploy check for its build mode.')
} finally {
  rmSync(home, { recursive: true, force: true })
}
