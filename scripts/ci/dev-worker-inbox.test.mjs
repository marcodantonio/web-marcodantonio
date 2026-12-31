import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { test } from 'node:test'

const migration = `
  export function execFileSync(binary, args, { env }) {
    if (binary !== process.execPath || args.join(' ') !== 'scripts/local-database.mjs migrate') {
      throw new Error('Expected only the local database command')
    }

    console.log('local', Boolean(env.DEV_INBOX_LAUNCH || env.MAIL_INBOX_TOKEN))

    if (env.FAIL_SETUP) {
      throw new Error('setup failed')
    }
  }

`
const astro = `
  export async function dev({server, vite}) {
    console.log('dev', server.port, vite.server.strictPort, process.env.DEV_INBOX_LAUNCH, Boolean(process.env.MAIL_INBOX_TOKEN))
    setImmediate(() => process.emit(process.env.SIGNAL))

    return { stop: async () => console.log('stopped') }
  }

`
const inbox = `
  export const server = {
    close: () => console.log('closed'),
    closeAllConnections: () => console.log('disconnected'),
  }

`
const preload = `
  import { registerHooks } from 'node:module'
  const modules = new Map([
    ['node:child_process', ${JSON.stringify(migration)}],
    ['astro', ${JSON.stringify(astro)}],
    ['./mail-inbox.mjs', ${JSON.stringify(inbox)}],
  ])
  registerHooks({
    resolve(name, context, next) {
      if (modules.has(name)) {
        return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(modules.get(name)) }
      }

      return next(name, context)
    },
  })
`

function launch(script, environment) {
  return spawnSync(
    process.execPath,
    ['--import', 'data:text/javascript,' + encodeURIComponent(preload), script, '--port', '8799'],
    {
      env: { PATH: '', DEV_INBOX_LAUNCH: '1', MAIL_INBOX_TOKEN: 'fixture', ...environment },
      encoding: 'utf8',
      timeout: 5000,
    }
  )
}

test('migration runs without the inbox flag and only the dev command gets it', () => {
  const run = launch('scripts/dev-worker-inbox.mjs', { SIGNAL: 'SIGTERM' })
  assert.equal(run.status, 143, run.stderr)
  assert.equal(run.stdout.trim(), 'local false\ndev 8799 true 1 true\nstopped')
})

test('the combined launcher closes Astro before detaching its own inbox', () => {
  const run = launch('scripts/dev.mjs', { SIGNAL: 'SIGINT' })
  assert.equal(run.status, 130, run.stderr)
  assert.equal(run.stdout.trim(), 'local false\ndev 8799 true 1 true\nstopped\nclosed\ndisconnected')
})

test('a database setup failure releases the mailbox without starting Astro', () => {
  const run = launch('scripts/dev.mjs', { FAIL_SETUP: '1' })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /setup failed/u)
  assert.equal(run.stdout.trim(), 'local false\nclosed\ndisconnected')
})
