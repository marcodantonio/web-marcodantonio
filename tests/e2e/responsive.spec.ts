import { expect, test } from '@playwright/test'
import { expectAccessible } from './axe.ts'
import { mockVisits, readSidewaysScroll } from './browser-fixtures.ts'

test('the visits mock records local requests without sending analytics', async ({ context, page }) => {
  const origin = 'http://127.0.0.1:8790'
  const methods = await mockVisits(context, origin)
  await page.route(origin + '/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>Visits</title><main><h1>Visits</h1></main></html>',
    })
  )
  await page.goto(origin)
  expect(await page.evaluate(async () => (await fetch('/api/visits', { method: 'POST' })).status)).toBe(204)
  expect(methods).toEqual(['POST'])

  for (const width of [320, 1360]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await readSidewaysScroll(page)).toBe(0)
    await expectAccessible(page)
  }
})
