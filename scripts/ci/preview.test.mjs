import assert from 'node:assert/strict'
import { test } from 'node:test'
import config from '../../playwright.config.ts'
import { previewConfig } from './preview.mjs'

test('Playwright previews the existing Worker bundle without development state or environment files', () => {
  const { webServer, use } = config
  assert.equal(webServer.command, 'node scripts/ci/preview.mjs')
  assert.equal(webServer.reuseExistingServer, false)
  assert.equal(use.bypassCSP, undefined)
  const { hostname, port } = new URL(use.baseURL)
  assert.equal(hostname, '127.0.0.1')
  assert.equal(webServer.env.E2E_PORT, port)
  const settings = previewConfig(port)
  assert.equal(settings.envDir, false)
  assert.equal(settings.configFile, false)
  assert.equal(settings.preview.host, hostname)
  assert.equal(settings.preview.port, Number(port))
  assert.equal(settings.preview.strictPort, true)
  assert.equal(settings.appType, 'mpa')
})

test('preview rejects invalid ports before starting Vite', () => {
  for (const raw of ['80', '', '0', 'NaN', '8787 --host', '2.1', '65536', '8e3', '0x2222', '08790', ' 8790']) {
    assert.throws(() => previewConfig(raw), /E2E_PORT/u)
  }
})

test('the preview replaces any required secret with a disposable value', async () => {
  const { default: site } = await import('../../cloudflare.config.ts')
  const target = typeof site === 'function' ? site({ isPreview: true, mode: 'production' }) : site

  for (const [name, binding] of Object.entries(target.worker.env)) {
    if (binding.type === 'secret') {
      const fixture = config.webServer.env[name]
      assert.ok(typeof fixture === 'string' && fixture.length > 0, 'Missing preview fixture for ' + name)
    }
  }
})
