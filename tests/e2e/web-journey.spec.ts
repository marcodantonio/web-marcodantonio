import type { Page } from '@playwright/test'
import { localBrowser } from '../../config/playwright-base.ts'
import { expectAccessible } from './axe.ts'
import { expect, test } from './browser-fixtures.ts'
import { journey } from './journey-site.ts'

const { baseURL } = localBrowser()
const { path, panelSelector, triggerSelector, openingName, hydration } = journey

async function waitForHydration(page: Page) {
  if (hydration) {
    await expect(page.locator(hydration.selector)).toHaveCount(hydration.count)
  }
}

test.use({ baseURL, locale: 'it-IT', reducedMotion: 'reduce' })

test.beforeEach(async ({ page }) => {
  await journey.prepare?.(page, baseURL)
})

test.describe('public Astro document', () => {
  test.use({ javaScriptEnabled: false, serviceWorkers: 'block' })

  test('keeps content and links usable without hydration or analytics', async ({ page, context, visitMethods }) => {
    await context.addCookies([{ name: 'consent', value: 'no', url: baseURL }])
    const response = await page.goto(path)

    expect(response?.status()).toBe(200)
    await expect(page.locator('html')).toHaveAttribute('lang', /^it(?:-|$)/iu)
    await expect(page).toHaveTitle(/\S/u)
    await expect(page.getByRole('main')).toBeVisible()
    const heading = page.getByRole('heading', { level: 1 }).first()
    await expect(heading).toBeVisible()
    await expect(heading).toHaveAccessibleName(/\S/u)

    const link = page.getByRole('link').first()
    await expect(link).toHaveAttribute('href', /\S/u)
    await link.focus()
    await expect(link).toBeFocused()
    expect(visitMethods).toEqual([])
  })
})

test('withdrawal survives reload and a fresh opt-in opens one sanitized visit', async ({
  page,
  context,
  visitMethods,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await context.addCookies([{ name: 'consent', value: 'no', url: baseURL }])
  await page.goto(path + '?trace=private-probe#private-probe')
  await waitForHydration(page)

  const panel = page.locator(panelSelector)
  const settings = page.locator(triggerSelector)
  const accept = panel.getByRole('button', { name: 'Accetta', exact: true })
  const refuse = panel.getByRole('button', { name: 'Rifiuta', exact: true })

  await expect(settings).toBeVisible()
  await expect(panel).toBeHidden()
  await settings.click()
  await expect(accept).toBeVisible()
  await expectAccessible(page, { include: [panelSelector] })
  expect(visitMethods).toEqual([])

  for (const round of [1, 2]) {
    const opening = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url() === baseURL + '/api/visits'
    )
    await accept.press('Enter')
    const sent = await opening
    expect(sent.postDataJSON()).toMatchObject({
      page: openingName,
      language: 'it',
      events: [{ kind: 'open', name: openingName }],
    })
    expect(sent.postData()).not.toContain('private-probe')
    expect(sent.headers()['referer'] ?? '').not.toContain('private-probe')
    await expect(panel).toBeHidden()
    expect((await context.cookies(baseURL)).find(({ name }) => name === 'consent')).toMatchObject({
      value: 'yes',
      path: '/',
    })

    await settings.click()
    await refuse.press('Enter')
    await expect(panel).toBeHidden()
    await expect.poll(() => visitMethods).toEqual(Array.from({ length: round }, () => ['POST', 'DELETE']).flat())
    await expect.poll(() => page.evaluate(() => localStorage.getItem('visit-removal-pending'))).toBeNull()
    expect((await context.cookies(baseURL)).find(({ name }) => name === 'consent')).toMatchObject({
      value: 'no',
      path: '/',
    })

    if (round === 1) {
      await page.reload()
      await waitForHydration(page)

      await expect(settings).toBeVisible()
      await expect(panel).toBeHidden()
      await settings.click()
      await expect(accept).toBeVisible()
      expect(visitMethods).toEqual(['POST', 'DELETE'])
    }
  }

  expect(errors).toEqual([])
})

test('a failed removal resumes on reload without collecting a new visit', async ({ context, page, visitMethods }) => {
  await context.addCookies([{ name: 'consent', value: 'yes', url: baseURL }])
  await page.goto(path)
  await waitForHydration(page)

  await expect.poll(() => visitMethods).toEqual(['POST'])

  const endpoint = baseURL + '/api/visits'
  await page.route(endpoint, (route) => {
    if (route.request().method() === 'DELETE') {
      return route.fulfill({ status: 503, json: { error: 'unavailable' } })
    }

    return route.fallback()
  })

  await page.locator(triggerSelector).click()
  const failed = page.waitForResponse(
    (response) => response.url() === endpoint && response.request().method() === 'DELETE' && response.status() === 503
  )
  await page.locator(panelSelector).getByRole('button', { name: 'Rifiuta', exact: true }).click()
  await failed
  const pending = () => page.evaluate(() => localStorage.getItem('visit-removal-pending'))
  await expect.poll(pending).toBe('1')
  expect((await context.cookies(baseURL)).find(({ name }) => name === 'consent')?.value).toBe('no')

  await page.unroute(endpoint)
  await page.reload()
  await waitForHydration(page)

  await expect.poll(() => visitMethods).toEqual(['POST', 'DELETE'])
  await expect.poll(pending).toBeNull()
  await expect(page.locator(panelSelector)).toBeHidden()
  await page.locator(triggerSelector).click()
  await expect(page.locator(panelSelector).getByRole('button', { name: 'Accetta', exact: true })).toBeVisible()
  expect(visitMethods).toEqual(['POST', 'DELETE'])
})
