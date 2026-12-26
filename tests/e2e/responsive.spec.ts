import { expectAccessible } from './axe.ts'
import { expect, readSidewaysScroll, test } from './browser-fixtures.ts'

test.use({ baseURL: 'http://127.0.0.1:8790' })

test('the visits mock records local requests without sending analytics', async ({ page, visitMethods }) => {
  await page.route('/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>Visits</title><main><h1>Visits</h1></main></html>',
    })
  )
  await page.goto('/')
  expect(await page.evaluate(async () => (await fetch('/api/visits', { method: 'POST' })).status)).toBe(204)
  expect(visitMethods).toEqual(['POST'])

  for (const width of [320, 1360]) {
    await page.setViewportSize({ width, height: 850 })
    expect(await readSidewaysScroll(page)).toBe(0)
    await expectAccessible(page)
  }
})
