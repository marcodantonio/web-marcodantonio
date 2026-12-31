/**
 * USAGE: Run with node --test scripts/ci/interaction-base.test.mjs and local Chromium.
 * SCOPE: Check the document stylesheet on native controls without building the site.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chromium } from '@playwright/test'
import { playwrightBase } from '../../config/playwright-base.ts'
import { focusRing, styles } from './test-site.mjs'

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8')

test('the site imports keyboard and pointer defaults with its own focus color', async () => {
  const entry = styles.map((file) => read('../../src/styles/' + file)).join('\n')
  const link = "@import './interaction-base.css';"

  assert.ok(entry.includes(link))
  const css = entry.replace(link, read('../../src/styles/interaction-base.css'))
  const browser = await chromium.launch({ ...playwrightBase.use.launchOptions, channel: playwrightBase.use.channel })

  try {
    const page = await browser.newPage({ colorScheme: 'light' })
    await page.route('**/*', (route) => route.abort())
    await page.setContent('<button>Save</button><button disabled>Delete</button><a href="#next">Next</a>')
    /* Adopt the real entry sheet without requesting fonts or remote assets. */
    await page.evaluate((source) => {
      const sheet = new CSSStyleSheet()
      sheet.replaceSync(source)
      document.adoptedStyleSheets = [sheet]
    }, css)
    await page.keyboard.press('Tab')
    const button = page.locator('button').first()
    const focus = await button.evaluate((element) => {
      const style = getComputedStyle(element)

      return [style.outlineStyle, style.outlineWidth, style.outlineOffset, style.outlineColor, style.cursor]
    })

    assert.deepEqual(focus, [...focusRing, 'pointer'])
    assert.equal(await page.locator(':disabled').evaluate((element) => getComputedStyle(element).cursor), 'not-allowed')
    /* Check the next interactive element in the system palette. */
    await page.emulateMedia({ forcedColors: 'active' })
    await page.keyboard.press('Tab')
    const linkStyle = await page.locator('a:focus-visible').evaluate((element) => {
      const style = getComputedStyle(element)

      return [style.outlineStyle, style.outlineWidth, style.outlineOffset]
    })

    assert.deepEqual(linkStyle, focusRing.slice(0, 3))
  } finally {
    await browser.close()
  }
})
