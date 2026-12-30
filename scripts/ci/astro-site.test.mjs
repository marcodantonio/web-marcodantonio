import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAstroConfig } from '../../config/astro-base.ts'
import { locale } from '../../src/i18n/locales.ts'
import config from '../../astro.config.ts'
import { developmentPort } from '../../config/local-ports.ts'

test('the site uses the same browser baseline and external styles for every Astro route', () => {
  assert.deepEqual(config.vite.build.cssTarget, ['safari18', 'ios18', 'chrome125', 'firefox128'])
  assert.equal(config.vite.build.assetsInlineLimit, 0)
  assert.equal(config.build.inlineStylesheets, 'never')
  assert.equal(createAstroConfig({}).server.port, developmentPort)
  assert.equal(config.server.port, developmentPort)
  assert.ok(['localhost', '127.0.0.1'].includes(config.server.host))
  assert.equal(config.vite.server.strictPort, true)
  assert.deepEqual(config.vite.server.watch.ignored, [
    '**/.cloudflare/**',
    '**/.wrangler/**',
    '**/.playwright-cli/**',
    '**/.playwright/**',
  ])
  assert.equal(config.vite.resolve?.alias?.['@'], undefined)
  assert.equal(config.prerenderConflictBehavior, 'error')
  assert.equal(config.output, 'server')
  assert.equal(config.session, false)
  assert.equal(config.adapter.name, '@astrojs/cloudflare')
})

test('the official adapter compiles local images without a site-specific service override', async () => {
  const base = await readFile(new URL('../../config/astro-base.ts', import.meta.url), 'utf8')
  assert.match(base, /imageService: 'compile'/u)
  const site = createAstroConfig({ worker: { prerenderEnvironment: 'node' } })
  assert.equal(site.adapter.name, config.adapter.name)
  assert.equal(site.build.inlineStylesheets, 'never')
  assert.deepEqual(site.vite.build.cssTarget, config.vite.build.cssTarget)
})

test('locale links follow the site catalog without adding redirects or automatic prefetch', () => {
  assert.deepEqual(config.i18n.locales, [...locale.languages])
  assert.equal(config.i18n.defaultLocale, locale.fallback)
  assert.equal(config.i18n.routing.redirectToDefaultLocale, false)
  assert.equal(config.i18n.routing.prefixDefaultLocale, true)
  assert.ok(!config.integrations?.some((integration) => integration.name === 'site-locale-routing'))
  assert.deepEqual(config.prefetch, { prefetchAll: false, defaultStrategy: 'tap' })
})

test('Astro uses prefixed file routes and leaves root language selection to the Worker', () => {
  for (const site of [createAstroConfig({}), config]) {
    assert.deepEqual(site.i18n.routing, { prefixDefaultLocale: true, redirectToDefaultLocale: false })
    assert.equal(site.build.format, 'file')
    assert.equal(site.trailingSlash, 'never')
  }
})

test('the base preserves the native Astro policy selected by a site', () => {
  const security = { csp: { algorithm: 'SHA-256' } }
  assert.deepEqual(createAstroConfig({ security }).security, security)
})

test('client build fields require explicit opt-in and never create Worker secrets', () => {
  assert.equal(createAstroConfig({}).env, undefined)
  const { env } = createAstroConfig({ publicBuildFields: ['PUBLIC_LABEL'] })
  assert.deepEqual(Object.keys(env.schema), ['PUBLIC_LABEL'])
  const field = env.schema.PUBLIC_LABEL
  assert.equal(field.context, 'client')
  assert.equal(field.access, 'public')
  assert.equal(field.optional, true)
})
