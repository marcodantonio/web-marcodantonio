import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { test } from 'node:test'
import { inboxPort, inboxToken } from '../dev-inbox.mjs'
import * as site from '../../worker/lib/inbox-site.ts'
import { localInbox } from '../../worker/modules/mail-contract.ts'

const { inboxUrl } = site

function restoreEnvironment(t, names) {
  const previous = names.map((name) => [name, process.env[name]])
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) {
        delete process.env[name]
      } else {
        process.env[name] = value
      }
    }
  })
}

test('the development inbox cannot be redirected or share a Worker port', () => {
  const port = Number(new URL(inboxUrl).port)
  assert.equal(inboxPort(8787, String(port)), port)
  assert.throws(() => inboxPort(port, String(port)), /separate from the Worker/u)
  assert.throws(() => inboxPort(8787, String(port + 1)), /Local inbox requires port/u)
  assert.throws(() => inboxPort(8787, '0'), /Local inbox requires port/u)
  assert.throws(() => inboxPort(8787, '0' + port), /Local inbox requires port/u)
})

test('the separate Worker rejects conflicts before importing migration or server code', () => {
  const preload = `
    import { registerHooks } from 'node:module'
    registerHooks({
      resolve(name, context, next) {
        if (['./cf.mjs', 'astro', './mail-inbox.mjs'].includes(name)) {
          throw new Error('Started too soon')
        }

        return next(name, context)
      },
    })
  `
  const port = new URL(inboxUrl).port
  const run = spawnSync(
    process.execPath,
    ['--import', 'data:text/javascript,' + encodeURIComponent(preload), 'scripts/dev-worker-inbox.mjs', '--port', port],
    { env: { PATH: '' }, encoding: 'utf8', timeout: 5000 }
  )
  assert.equal(run.status, 1)
  assert.match(run.stderr, /separate from the Worker/u)
})

test('local tokens are preserved exactly or rejected before starting a listener', () => {
  const token = randomUUID()
  assert.equal(inboxToken(token), token)

  assert.throws(() => inboxToken(undefined), /requires MAIL_INBOX_TOKEN/u)

  for (const invalid of [' ', ' ' + token, token + '\n', token + '\u0000']) {
    assert.throws(() => inboxToken(invalid), { message: 'Invalid local inbox token' })
  }
})

test('both separate launchers require the same explicit credential before listening', () => {
  for (const launcher of ['scripts/mail-inbox.mjs', 'scripts/dev-worker-inbox.mjs']) {
    const run = spawnSync(process.execPath, [launcher], { env: { PATH: '' }, encoding: 'utf8', timeout: 5000 })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /requires MAIL_INBOX_TOKEN/u)
  }
})

test('the mailbox command rejects an unrelated port before listening', () => {
  const run = spawnSync(process.execPath, ['scripts/mail-inbox.mjs'], {
    env: { PATH: '', MAIL_INBOX_PORT: '1' },
    encoding: 'utf8',
    timeout: 5000,
  })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /Local inbox requires port/u)
})

test('only local inbox settings supply the Worker with the mailbox credential', async (t) => {
  const token = randomUUID()
  restoreEnvironment(t, ['MAIL_INBOX_TOKEN', 'DEV_INBOX_LAUNCH'])
  process.env.MAIL_INBOX_TOKEN = token
  delete process.env.DEV_INBOX_LAUNCH
  const { default: normal } = await import('../../cloudflare.config.ts?without-inbox')
  const published = typeof normal === 'function' ? normal({ mode: 'production', isPreview: false }) : normal
  assert.ok(!Object.hasOwn(published.worker.env, 'MAIL_INBOX_TOKEN'))

  process.env.DEV_INBOX_LAUNCH = '1'
  const { default: enabled } = await import('../../cloudflare.config.ts?with-inbox')
  const local = typeof enabled === 'function' ? enabled({ mode: 'development', isPreview: false }) : enabled
  assert.equal(local.worker.env.MAIL_INBOX_DEV.value, '1')
  assert.equal(local.worker.env.SMTP_RELAY_URL, undefined)

  // Vite denies access to files imported by the Cloudflare configuration.
  const config = readFileSync(new URL('../../cloudflare.config.ts', import.meta.url), 'utf8')
  assert.equal(config.includes('worker/lib/inbox-site'), false)
  assert.ok(local.worker.env.MAIL_INBOX_TOKEN?.value === token)

  if (typeof enabled === 'function') {
    assert.ok(!Object.hasOwn(enabled({ mode: 'production', isPreview: false }).worker.env, 'MAIL_INBOX_TOKEN'))
  }
})

test('a protected loopback mailbox rejects missing and wrong credentials and accepts a matching Worker', async (t) => {
  const token = randomUUID()
  restoreEnvironment(t, ['MAIL_INBOX_PORT', 'MAIL_INBOX_TOKEN'])
  process.env.MAIL_INBOX_PORT = '0'
  process.env.MAIL_INBOX_TOKEN = token
  const { server } = await import('../mail-inbox.mjs')
  t.after(() => server[Symbol.asyncDispose]())
  const { address, port } = server.address()
  assert.equal(address, '127.0.0.1')
  const url = new URL(inboxUrl)
  url.port = String(port)
  const send = globalThis.fetch
  t.mock.method(globalThis, 'fetch', (target, options) => {
    assert.equal(target, inboxUrl)
    assert.equal(options.redirect, 'manual')

    return send(url, options)
  })

  const letter = {
    from: { email: 'sender@example.test' },
    to: [{ email: 'local@example.test' }],
    subject: 'Local',
    text: 'Body',
  }

  const env = { MAIL_INBOX_DEV: '1' }
  assert.throws(() => localInbox({ ...env, MAIL_INBOX_TOKEN: token }, false), /Invalid development/u)
  await assert.rejects(localInbox(env, true).capture(letter), /Local mail capture failed/u)
  await assert.rejects(
    localInbox({ ...env, MAIL_INBOX_TOKEN: randomUUID() }, true).capture(letter),
    /Local mail capture failed/u
  )
  await localInbox({ ...env, MAIL_INBOX_TOKEN: token }, true).capture(letter)
})
