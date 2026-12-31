import { readFileSync } from 'node:fs'
import process from 'node:process'
import { applyMigrations, resolveDatabase, runCf } from './ci/cf.mjs'
import { profile } from './ci/site-profile.mjs'

/** @type {Record<string, () => void>} */
const commands = {
  migrate: () => applyMigrations('local'),
  seed() {
    applyMigrations('local')

    for (const file of profile.seeds) {
      const sql = readFileSync(file, 'utf8')
      // The `=` form is necessary: a statement can start with a `--` comment.
      runCf(['d1', 'raw', resolveDatabase('local').id, '--sql=' + sql, '--local'], { label: 'D1 seed' })
      console.log('Seeded the local database from ' + file)
    }
  },
}

const [name, ...extra] = process.argv.slice(2)

if (extra.length || !Object.hasOwn(commands, name)) {
  throw new Error('Use one of: ' + Object.keys(commands).join(', '))
}

commands[name]()
