/** Opens the built site in Chrome: errors, sideways scroll, language and theme. Build first, then: npm run test:e2e */
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { chromium } from 'playwright-core'

const PAGES = ['/', '/en', '/esplora', '/en/explore']
const WINDOWS = [
  { width: 390, height: 844 },
  { width: 1360, height: 850 },
]
const problems = []

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, 'localhost', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })

async function startSite() {
  const port = await freePort()
  // Its own group, so the runtime of the Worker stops with it.
  const server = spawn('npx', ['astro', 'preview', '--port', String(port), '--ignore-lock'], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
  })
  let output = ''
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (data) => (output += data))
  const stop = () => {
    try {
      process.kill(-server.pid)
    } catch {
      // It has already stopped.
    }
  }
  const address = `http://localhost:${port}`
  for (let tries = 0; tries < 120 && server.exitCode === null; tries++) {
    const ready = await fetch(`${address}/en`).then(
      ({ ok }) => ok,
      () => false
    )
    if (ready) return { address, stop }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  stop()
  throw new Error(`The site did not start:\n${output}`)
}

async function open(browser, address, path, viewport) {
  const name = `${path} at ${viewport.width}`
  // The language of the browser must not send "/" to "/en".
  const context = await browser.newContext({ viewport, locale: 'it-IT', colorScheme: 'light' })
  await context.addCookies([{ name: 'consent', value: 'no', url: address }])
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  page.on('pageerror', (error) => problems.push(`${name}: ${error}`))
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`${name}: ${message.text()} (${message.location().url})`)
  })
  const response = await page.goto(address + path)
  if (response.status() !== 200) problems.push(`${name}: status ${response.status()}`)
  // React has taken the page.
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'))
  return { name, page }
}

async function checkWidth(name, page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (extra > 0) problems.push(`${name}: ${extra}px of sideways scroll`)
}

async function checkPage(browser, address, path, viewport) {
  const { name, page } = await open(browser, address, path, viewport)
  if (await page.locator('main[data-part="explore"]').count()) {
    // "off" is the picture that stays when the map cannot start.
    await page.waitForSelector('main[data-state="on"], main[data-state="off"]')
    if (await page.locator('main[data-state="off"]').count()) problems.push(`${name}: the map did not start`)
  } else {
    const chapters = page.locator('main [data-chapter]')
    for (let at = 0; at < (await chapters.count()); at++) {
      await chapters.nth(at).evaluate((chapter) => chapter.scrollIntoView({ behavior: 'instant' }))
      await page.waitForTimeout(250)
      await checkWidth(`${name}, chapter ${at + 1}`, page)
    }
  }
  await page.waitForTimeout(500)
  await checkWidth(name, page)
  await page.context().close()
}

async function checkSwitches(browser, address, viewport) {
  const { name, page } = await open(browser, address, '/', viewport)
  const isDark = () => page.evaluate(() => document.documentElement.classList.contains('dark'))
  const expect = (fact, text) => fact || problems.push(`${name}: ${text}`)

  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.waitForURL('**/en')
  await page.waitForFunction(() => document.documentElement.lang === 'en')
  await page.getByRole('link', { name: 'Skip', exact: false }).first().waitFor({ state: 'attached' })
  await page.getByRole('button', { name: 'Dark', exact: false }).click()
  expect(await isDark(), 'the dark theme does not start')
  await page.reload()
  expect(await isDark(), 'the dark theme does not stay after a reload')
  await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'))
  await page.getByRole('button', { name: 'Light', exact: false }).click()
  expect(!(await isDark()), 'the light theme does not come back')
  await page.getByRole('button', { name: 'Italiano', exact: true }).click()
  await page.waitForFunction(() => document.documentElement.lang === 'it' && location.pathname === '/')
  await page.context().close()
}

const { address, stop } = await startSite()
process.once('SIGINT', () => process.exit(130))
process.once('exit', stop)
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] })
try {
  for (const viewport of WINDOWS) {
    for (const path of PAGES) await checkPage(browser, address, path, viewport)
    await checkSwitches(browser, address, viewport)
  }
} finally {
  await browser.close()
}
if (problems.length) {
  console.error([...new Set(problems)].join('\n'))
  process.exit(1)
}
console.log(`${PAGES.length} pages in ${WINDOWS.length} windows, language and theme: no problems`)
process.exit(0)
