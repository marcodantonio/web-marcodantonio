import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { browserPattern } from '../../config/browser-project.ts'
import { localChrome } from '../../config/local-chrome.ts'
import { browserPort, defaultBrowserPort } from '../../config/browser-server.ts'
import { localBrowser, playwrightBase } from '../../config/playwright-base.ts'
import { site } from '../../config/playwright-site.ts'
import { developmentPort } from '../../config/local-ports.ts'
import e2e from '../../playwright.config.ts'
import config from '../../vitest.config.ts'
import { defaultPort } from '../dev-site.mjs'
import { policy } from './coverage-reporter.mjs'

test('browser ports are canonical decimal values shared by the runner and the server', () => {
  for (const raw of [undefined, '', '80', '1023', '65536', '8790.0', '8e3', '0x2222', '08790', ' 8790', '8790 ']) {
    assert.throws(() => browserPort(raw), /E2E_PORT/u)
  }

  for (const raw of ['1024', '8790', '65535']) {
    assert.equal(browserPort(raw), Number(raw))
  }
})

const projects = config.test.projects
const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'))

test('local development and browser origins do not overlap across checkouts', () => {
  const ports = new Map([
    ['ameliepetrillo', [8786, 8790]],
    ['aircheck-saas', [8787, 8791]],
    ['web', [8788, 8792]],
    ['portfolio', [3000, 8793]],
  ])
  const reserved = [...ports.values()].flat()
  assert.equal(new Set(reserved).size, reserved.length)
  assert.deepEqual([developmentPort, browserPort(defaultBrowserPort)], ports.get(manifest.name))
  assert.equal(defaultPort, developmentPort)
  assert.equal(localBrowser().port, browserPort(process.env.E2E_PORT ?? defaultBrowserPort))
})

test('interactive suites use the same Playwright install as end-to-end tests', () => {
  const { devDependencies } = manifest
  assert.equal(devDependencies['@vitest/browser-playwright'], devDependencies.vitest)
  const { packages } = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'))
  assert.equal(packages['node_modules/playwright'].version, devDependencies['@playwright/test'])

  const project = projects.find(({ test }) => test.name === 'dom')
  const { browser } = project.test
  assert.equal(browserPattern, 'tests/**/*.browser.test.ts')
  assert.deepEqual(project.test.include, [browserPattern])
  assert.equal(project.test.api.host, '127.0.0.1')
  assert.deepEqual(browser.viewport, { width: 1024, height: 768 })
  assert.equal(browser.enabled, true)
  assert.equal(browser.headless, true)
  assert.equal(project.test.isolate ?? config.test.isolate, true)
  assert.equal(browser.provider.name, 'playwright')
  assert.deepEqual(browser.provider.options.launchOptions.args, localChrome.args)
  assert.equal(browser.provider.options.launchOptions.channel, playwrightBase.use.channel)
  assert.equal(playwrightBase.use.serviceWorkers, 'block')
  assert.deepEqual(playwrightBase.use.launchOptions.args, localChrome.args)
  assert.equal(browser.instances.length, 1)
  assert.equal(browser.instances[0].browser, playwrightBase.use.browserName)
  assert.equal(browser.instances[0].name, 'chrome')

  assert.equal(project.oxc?.jsx?.runtime, undefined)
  assert.equal(project.resolve?.dedupe?.includes('react') ?? false, false)

  if (manifest.name === 'ameliepetrillo') {
    assert.ok(project.resolve.alias['astro:transitions/client'])
    assert.ok(project.optimizeDeps.include.includes('i18next'))
  } else if (manifest.name !== 'web') {
    assert.ok((project.resolve ?? config.resolve).alias['@'])
  }
})

test('each Vitest file has a single owner consistent with the coverage inventory', () => {
  const files = globSync(policy.include, { exclude: ['tests/e2e/**'] })
  const owners = new Set()

  for (const file of files) {
    const matches = (pattern) => matchesGlob(file, pattern)
    const selected = projects.filter(({ test }) => test.include.some(matches) && !test.exclude?.some(matches))
    assert.equal(selected.length, 1, file)
    const { test } = selected[0]
    const suite = policy.suites.find(({ pattern }) => matches(pattern))
    const project = test.browser?.instances[0].name ?? test.name
    assert.equal(suite?.project, project, file)
    owners.add(project)

    if (project === 'chrome') {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /@vitest-environment\s|from ['"]node:/u, file)
    }
  }

  assert.deepEqual(owners, new Set(['chrome', 'worker', 'node']))
})

test('the effective Vitest projects isolate Worker, Node, Chrome and Playwright files', () => {
  const [node, worker, dom] = projects
  assert.deepEqual(
    projects.map(({ test }) => test.name),
    ['node', 'worker', 'dom']
  )
  assert.deepEqual(
    worker.plugins.map((plugin) => plugin.name),
    ['@cloudflare/vitest-plugin']
  )
  assert.equal(node.plugins, undefined)
  assert.equal(dom.plugins, undefined)
  assert.equal(config.test.coverage.provider, 'istanbul')
  assert.equal(config.test.coverage.reportOnFailure, true)
  assert.deepEqual(config.test.coverage.include, policy.coverage.include)

  for (const project of projects) {
    assert.equal(project.extends, true)
    assert.ok(project.test.exclude.includes('tests/e2e/**'))
  }

  const owners = (file) =>
    projects
      .filter(
        ({ test }) =>
          test.include.some((pattern) => matchesGlob(file, pattern)) &&
          !test.exclude.some((pattern) => matchesGlob(file, pattern))
      )
      .map(({ test }) => test.name)

  for (const file of [
    'tests/e2e/example.browser.test.ts',
    'tests/e2e/example.test.ts',
    'tests/e2e/example.spec.ts',
    'tests/api/setup.ts',
  ]) {
    assert.deepEqual(owners(file), [], file)
  }

  assert.deepEqual(owners('tests/dom/nested.browser.test.ts'), ['dom'])
  assert.deepEqual(owners('tests/feedback.test.ts'), ['node'])

  if (manifest.name === 'aircheck-saas') {
    assert.deepEqual(owners('tests/api/nested/request.test.ts'), ['worker'])
    assert.deepEqual(owners('tests/api/nested/request.spec.ts'), ['worker'])
    assert.deepEqual(owners('tests/api/example.browser.test.ts'), ['dom'])
    assert.deepEqual(owners('tests/ops/example.browser.test.ts'), ['dom'])
    assert.deepEqual(owners('tests/ops/check.test.ts'), ['node'])
    assert.deepEqual(owners('tests/ui/render.spec.ts'), ['node'])
    assert.deepEqual(worker.test.setupFiles, ['tests/api/setup.ts'])
    assert.deepEqual(node.test.setupFiles, ['tests/setup.ts', 'tests/password-transport.ts'])
    assert.deepEqual(dom.test.setupFiles, ['tests/browser-setup.ts'])
    assert.ok(dom.test.browser.commands.auditListbox)
    assert.deepEqual(worker.test.deps.optimizer.ssr.include, ['stripe'])
  } else {
    assert.deepEqual(owners('tests/api.test.ts'), ['worker'])

    if (manifest.name === 'ameliepetrillo') {
      assert.deepEqual(owners('tests/worker-integration.test.ts'), ['worker'])
      assert.deepEqual(owners('tests/i18next-catalog.test.ts'), ['worker'])
      assert.equal(worker.test.css, true)
      assert.equal(config.test.maxWorkers, '60%')
      assert.notEqual(config.test.fileParallelism, false)
    }

    if (manifest.name === 'web') {
      assert.deepEqual(owners('tests/auth-passkeys.test.ts'), ['worker'])
      assert.equal(node.test.testTimeout, 10_000)
    }
  }
})

test('the effective Playwright profiles keep the full desktop suite and only repeat intended scenarios', () => {
  const { projects, use } = e2e
  assert.equal(e2e.forbidOnly, true)
  assert.equal(e2e.retries, 0)
  assert.equal(use.channel, 'chrome')
  assert.equal(use.serviceWorkers, 'block')
  assert.deepEqual(use.launchOptions.args.slice(0, localChrome.args.length), localChrome.args)
  assert.deepEqual(
    projects.map((project) => project.name),
    ['desktop', 'phone', 'tablet']
  )
  const [desktop, phone, tablet] = projects
  const flow = manifest.name === 'aircheck-saas' ? 'mobile-flow.spec.mjs' : 'mobile-flow.spec.ts'
  assert.ok(globSync('tests/e2e/' + flow).length)

  for (const project of [phone, tablet]) {
    if (project.testMatch) {
      assert.match('/tests/e2e/' + flow, project.testMatch)
      assert.match('/tests/e2e/web-journey.spec.ts', project.testMatch)
      assert.doesNotMatch('/tests/e2e/other-mobile-flow.spec.ts', project.testMatch)
    }
  }

  const [directory, port, run] = e2e.outputDir.split('/')
  assert.equal(directory, '.playwright')
  assert.equal(port, String(localBrowser().port))
  assert.equal(run, process.env.E2E_RUN_ID)
  assert.match(run, /^[a-f0-9-]{36}$/u)
  assert.deepEqual(tablet.use.viewport, { width: 768, height: 1024 })
  assert.equal(tablet.use.hasTouch, true)
  assert.equal(tablet.use.isMobile, true)
  assert.match('/tests/e2e/responsive.spec.ts', tablet.testMatch)
  assert.doesNotMatch('/tests/e2e/account.spec.ts', tablet.testMatch)
  assert.match('static DOM @desktop-only', tablet.grepInvert)
  assert.equal(desktop.testMatch, undefined)
  assert.equal(desktop.testIgnore, undefined)
  assert.deepEqual(phone.use.viewport, { width: 390, height: 844 })
  const portfolio = manifest.name === 'portfolio'
  const dashboard = manifest.name === 'aircheck-saas'
  const atelier = manifest.name === 'ameliepetrillo'
  const viewport = dashboard
    ? { width: 1400, height: 900 }
    : portfolio
      ? { width: 1360, height: 850 }
      : { width: 1280, height: 720 }
  assert.deepEqual(desktop.use.viewport, viewport)
  assert.equal(site.fullPhone, portfolio)
  assert.equal(site.server, dashboard ? 'fixture' : atelier ? 'astro' : 'preview')
  assert.equal(e2e.workers, dashboard ? 3 : atelier ? 1 : 4)
  assert.equal(e2e.fullyParallel, !dashboard && !atelier)

  if (dashboard) {
    assert.equal(e2e.webServer, undefined)
    assert.equal(use.baseURL, undefined)
    assert.equal(use.actionTimeout, 30_000)
    assert.equal(use.navigationTimeout, 30_000)
    assert.equal(e2e.timeout, 120_000)
    assert.equal(e2e.expect.timeout, 30_000)
    assert.equal(site.responsive.assets, '.cloudflare/output/v1/workers/default/assets')
    assert.equal(e2e.globalSetup, './tests/e2e/ui.mjs')
  } else {
    const { port, baseURL } = localBrowser()
    assert.equal(use.baseURL, baseURL)
    assert.equal(e2e.webServer.env.E2E_PORT, String(port))
    assert.equal(e2e.webServer.env.ASTRO_TELEMETRY_DISABLED, '1')
    assert.equal(e2e.webServer.url, baseURL + (atelier ? '/api/health' : portfolio ? '/en' : '/it'))
    assert.deepEqual(e2e.webServer.gracefulShutdown, { signal: 'SIGTERM', timeout: 10_000 })
    assert.equal(e2e.webServer.reuseExistingServer, false)
    assert.equal(new URL(use.baseURL).hostname, '127.0.0.1')

    if (atelier) {
      assert.equal(e2e.globalSetup, './tests/e2e/global-setup.ts')
      assert.equal(e2e.webServer.env.PUBLIC_APP_URL, baseURL)
      assert.equal(e2e.webServer.command, 'node scripts/e2e-server.mjs')
      assert.equal(e2e.webServer.timeout, 120_000)
      assert.equal(e2e.expect.timeout, 7_500)
    } else {
      assert.equal(e2e.globalSetup, './config/playwright-startup.ts')
      assert.equal(e2e.webServer.command, 'node scripts/ci/preview.mjs')
    }
  }

  assert.match('static DOM @desktop-only', phone.grepInvert)

  if (portfolio) {
    assert.equal(phone.testMatch, undefined)
    assert.equal(phone.use.isMobile, undefined)
    assert.equal(phone.use.hasTouch, undefined)
    assert.equal(use.locale, 'it-IT')
    assert.equal(use.colorScheme, 'light')
  } else {
    assert.match('/tests/e2e/responsive.spec.ts', phone.testMatch)
    assert.equal(phone.use.isMobile, true)
    assert.equal(phone.use.hasTouch, true)

    for (const file of [
      'tests/e2e/auth.spec.ts',
      'tests/e2e/ui.spec.mjs',
      'tests/e2e/layout.spec.ts',
      'tests/e2e/nonresponsive.spec.ts',
    ]) {
      assert.doesNotMatch(file, phone.testMatch)
    }
  }
})

if (manifest.name === 'ameliepetrillo' || manifest.name === 'portfolio') {
  test('Worker instances in one run share the same disposable credentials', async () => {
    const { workerOptions } = await import('../../config/vitest-site.ts')
    const first = workerOptions().miniflare.bindings
    const second = workerOptions().miniflare.bindings
    const keys = manifest.name === 'portfolio' ? ['TURNSTILE_SECRET_KEY'] : ['JWT_SECRET', 'ENCRYPTION_KEY']

    for (const key of keys) {
      assert.ok(typeof first[key] === 'string' && first[key].length > 0 && first[key] === second[key], key)
    }
  })
}
