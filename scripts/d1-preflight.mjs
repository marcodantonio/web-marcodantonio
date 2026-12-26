import process from 'node:process'
import { parseArgs } from 'node:util'
import { targets } from './ci/d1-bindings.mjs'
import { preflight } from './ci/cloudflare-release.mjs'

if (import.meta.main) {
  const { values } = parseArgs({ args: process.argv.slice(2), options: { target: { type: 'string', multiple: true } } })

  if (values.target?.length !== 1) {
    throw new Error('Specify exactly one --target')
  }

  preflight(targets, values.target[0])
  console.log('Verified local D1 binding for ' + values.target[0])
}
