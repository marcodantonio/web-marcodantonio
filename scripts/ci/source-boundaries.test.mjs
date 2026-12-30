import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inspectSource } from './source-boundaries.mjs'

test('UI primitives are independent of pages, screens and product features', () => {
  const ui = 'src/components/ui/menu.tsx'

  for (const code of [
    "export { Nav } from '../../features/nav'",
    "import '@/screens/billing'",
    "const late = import('@/pages/cart')",
    "import { env } from 'cloudflare:workers'",
  ]) {
    assert.ok(inspectSource(ui, code, 'ui').length, code)
  }

  assert.deepEqual(inspectSource(ui, "import { feedback } from '@/lib/feedback'", 'ui'), [])
  assert.deepEqual(inspectSource('src/pages/menu.astro', "---\nimport Menu from '@/features/nav'\n---", 'ui'), [])
})

test('frontend code cannot issue database queries or read Worker secrets', () => {
  const page = 'src/pages/account.astro'

  for (const code of [
    "env.DB.prepare('SELECT 1')",
    'await database.batch(statements)',
    'const result = env.VISITS.exec(sql)',
    "import { env } from 'cloudflare:workers'",
    "import server from '../../worker/index'",
    "import { getUser } from '@/lib/user.server'",
    "export { token } from '@/features/email.server.ts'",
    "import { type Settings, load } from '../../worker/lib/database'",
    "const late = import('../../worker/modules/auth/secret.service')",
  ]) {
    assert.ok(inspectSource(page, '<script>' + code + '</script>', 'server').length, code)
  }

  assert.deepEqual(inspectSource(page, '---\nimport { env } from "cloudflare:workers"\n---', 'server'), [])
  assert.deepEqual(inspectSource('src/auth.ts', "import type { Env } from '../worker/index'", 'server'), [])
  assert.deepEqual(inspectSource('src/ui.ts', "import { type Worker } from '../worker/index'", 'server'), [])
  assert.deepEqual(inspectSource('src/ui.ts', "export { type Config } from './page.server'", 'server'), [])
  assert.deepEqual(
    inspectSource('src/pages/auth.ts', "export { handler as action } from './auth.server'", 'server'),
    []
  )
  const metadata = '<script type="application/ld+json" set:html={graph} />'
  const script = '<script>import "@/lib/secrets.server"</script>'
  assert.deepEqual(inspectSource(page, metadata + '<div>db.prepare(sql)</div>' + script, 'server'), [
    'client code imports src/lib/secrets.server',
  ])
  assert.deepEqual(inspectSource('src/input.ts', 'guard.current?.prepare()', 'server'), [])
  assert.deepEqual(inspectSource('src/a.ts', "const example = 'database.prepare(query)'", 'server'), [])
})

test('only the Astro Actions entry may delegate to server modules from the actions directory', () => {
  const entry = 'src/actions/index.ts'
  const code = "import { submit } from '../features/contact.route.server'"

  assert.deepEqual(inspectSource(entry, code, 'server'), [])
  assert.equal(inspectSource('src/actions/client.ts', code, 'server').length, 1)
  assert.equal(inspectSource(entry, 'db.prepare(sql)', 'server').length, 1)

  for (const path of ['@/actions', '@/actions/index', '@/actions/index.ts']) {
    assert.equal(inspectSource('src/client.ts', "import '" + path + "'", 'server').length, 1)
  }
})

test('checks static bracket access and local browser imports without reporting credential contents', () => {
  for (const code of [
    "env['DB'].prepare(sql)",
    "env.AIRCHECK_DB?.['batch'](queries)",
    "env['VISITS']['exec'](sql)",
    '(database as D1Database).withSession()',
  ]) {
    assert.deepEqual(inspectSource('src/example.ts', code, 'server'), [
      'direct database operation in presentation code',
    ])
  }

  for (const code of [
    "import { key } from 'astro:env/server'",
    "const late = import('/src/lib/key.server.ts?raw')",
    "const module = require('../worker/lib/internal')",
    "export * from '@/lib/key.server.mts'",
    "import '@/lib/key.server.ts#value'",
  ]) {
    assert.equal(inspectSource('src/client.ts', code, 'server').length, 1, code)
  }

  for (const code of ['process.env.JWT_SECRET', "import.meta.env['TURNSTILE_SECRET_KEY']", 'env.TOTP_ENCRYPTION_KEY']) {
    assert.deepEqual(inspectSource('src/client.ts', code, 'server'), ['client code reads a private binding'])
    assert.deepEqual(inspectSource('src/client.server.ts', code, 'server'), [])
  }

  assert.deepEqual(inspectSource('src/client.ts', 'import.meta.env.PUBLIC_TURNSTILE_SITE_KEY', 'server'), [])
  assert.deepEqual(inspectSource('src/client.ts', "editor['prepare']()", 'server'), [])
  assert.deepEqual(inspectSource('src/client.ts', "import type { Env } from 'astro:env/server'", 'server'), [])
})

test('client code cannot extract a private binding by destructuring or aliasing', () => {
  for (const code of [
    'const { STRIPE_SECRET_KEY: key } = env',
    'const { TOTP_ENCRYPTION_KEY } = context.env',
    "const { 'APPLE_PRIVATE_KEY': key } = import.meta.env",
  ]) {
    assert.deepEqual(inspectSource('src/example.ts', code, 'server'), ['client code reads a private binding'])
  }
  assert.deepEqual(inspectSource('src/example.ts', 'const { PUBLIC_NAME } = env', 'server'), [])
})
