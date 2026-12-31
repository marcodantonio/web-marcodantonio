/** Exercise both real forms with local challenges and no network outside the preview. */
import { expectAccessible } from './axe.ts'
import type { Page } from '@playwright/test'
import { getTranslations, type Language } from '../../src/i18n'
import { homePath } from '../../src/lib/locale'
import { expect, test } from './fixture'

type ScriptResult = 'ready' | 'empty' | 'no-id'
type Challenge = {
  sitekey: string
  action: string
  theme: string
  execution: string
  appearance: string
  retry: string
  callback: (token: string) => void
  'error-callback': () => void
  'expired-callback': () => void
  'timeout-callback': () => void
}

declare global {
  interface Window {
    challenges: { calls: string[]; options: Challenge[] }
  }
}

/** Use distinct provider IDs and keep old callbacks so the test can deliver late events. */
function installProvider(result: ScriptResult) {
  const calls: string[] = []
  const options: Challenge[] = []
  window.challenges = { calls, options }
  Object.assign(window, {
    turnstile: {
      render(element: HTMLElement, config: Challenge) {
        const id = options.push(config)
        calls.push(`render ${element.id} ${config.theme} ${id}`)

        if (
          !config.sitekey ||
          config.action !== (element.id === 'ask-guard' ? 'personai' : 'contact') ||
          'size' in config ||
          config.execution !== 'execute' ||
          config.appearance !== 'execute' ||
          config.retry !== 'never'
        ) {
          throw new Error('Invalid challenge options')
        }

        return result === 'no-id' && id === 1 ? undefined : String(id)
      },
      reset(id: string) {
        calls.push(`reset ${id}`)
        options[Number(id) - 1]?.callback('stale')
      },
      execute(id: string) {
        calls.push(`execute ${id}`)
      },
      remove(id: string) {
        calls.push(`remove ${id}`)
      },
    },
  })
}

test.use({ contextOptions: { reducedMotion: 'reduce' } })

/** Hold the script until the test releases it. Only the local preview can serve other files. */
async function open(page: Page, baseURL: string | undefined, lang: Language) {
  const downloads: string[] = []
  const posts: string[] = []
  const script = Promise.withResolvers<ScriptResult>()
  const t = getTranslations(lang)

  await page.context().route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())

    if (url.href === 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit') {
      const attempt = downloads.push(url.href)
      const result = attempt === 1 ? await script.promise : 'ready'

      if (result !== 'empty') {
        await page.evaluate(installProvider, result)
      }

      return route.fulfill({ contentType: 'application/javascript', body: '' })
    }

    if (url.origin === baseURL) {
      if (request.method() === 'GET' && !url.pathname.startsWith('/api/')) {
        return route.continue()
      }

      if (request.method() === 'POST' && url.pathname === '/api/personai') {
        posts.push(`chat ${request.postDataJSON().turnstileToken}`)

        return route.fulfill({ json: { answer: 'Received' } })
      }

      if (request.method() === 'POST' && url.pathname === '/api/contact') {
        const form = await new Response(request.postData(), { headers: request.headers() }).formData()
        posts.push(`mail ${form.get('cf-turnstile-response')}`)

        return route.fulfill({ json: {} })
      }
    }

    await route.abort()
    throw new Error(`Unexpected request to ${url.pathname}`)
  })

  await page.goto(homePath(lang))
  await expect(page.locator('html')).toHaveAttribute('data-site-ready', '')
  await expect(page.locator('[data-part="guard"]')).toHaveCount(0)
  expect(downloads).toHaveLength(0)

  return {
    downloads,
    posts,
    release: (result: ScriptResult = 'ready') => script.resolve(result),
    calls: () => page.evaluate(() => window.challenges?.calls ?? []),
    prompt: page.locator('#ask [data-part="prompts"] button').first(),
    question: page.getByRole('textbox', { name: t.ask.placeholder }),
    email: page.getByRole('textbox', { name: t.contact.email, exact: true }),
    message: page.getByRole('textbox', { name: t.contact.message, exact: true }),
    send: page.getByRole('button', { name: t.contact.send, exact: true }),
  }
}

/** Check the whole page, including announcements and form controls. */
async function audit(page: Page) {
  // Let the answer fade in and the page colors reach the selected theme.
  const answers = page.getByRole('log').locator('[data-from="marco"]')

  if (await answers.count()) {
    await expect(answers.last()).toHaveCSS('opacity', '1')
  }

  await expect
    .poll(() =>
      page.evaluate(() => document.getAnimations().filter((animation) => animation instanceof CSSTransition).length)
    )
    .toBe(0)
  await expectAccessible(page, { targetSize: true })
}

for (const response of [
  { status: 502, json: {} },
  { status: 200, json: { unexpected: true } },
]) {
  test(`contact preserves the draft after an unexpected ${response.status} reply`, async ({
    page,
    baseURL,
    pageErrors,
  }) => {
    const { email, message, send, release, calls } = await open(page, baseURL, 'en')
    const form = page.locator('form[data-part="contact-form"]')
    await expect(form).toHaveAttribute('method', 'post')
    await expect(form).toHaveAttribute('action', '/api/contact')
    await expect(form).toHaveAttribute('enctype', 'multipart/form-data')
    let requests = 0
    await page.route('**/api/contact', (route) => {
      requests++

      return route.fulfill(response)
    })
    release()
    await email.fill('visitor@example.test')
    await message.fill('Keep this draft')
    await send.press('Enter')
    await expect.poll(calls).toContain('execute 1')
    await expect(form).toHaveAttribute('aria-busy', 'true')
    await expect(email).not.toBeEditable()
    await expect(message).not.toBeEditable()
    await form.evaluate((element) => {
      if (element instanceof HTMLFormElement) {
        element.requestSubmit()
      }
    })
    await page.evaluate(() => window.challenges.options[0]?.callback('proof'))
    await expect(send).toBeEnabled()
    await expect(form).toHaveAttribute('aria-busy', 'false')
    await expect(message).toBeEditable()
    await expect(message).toHaveValue('Keep this draft')
    await expect(email).toHaveValue('visitor@example.test')
    await expect(page.getByText(getTranslations('en').errors.uncertain, { exact: true })).toBeVisible()
    expect(requests).toBe(1)

    if (response.status === 502) {
      const expected = `Failed to load resource: the server responded with a status of 502 (Bad Gateway) (${baseURL}/api/contact)`
      await expect.poll(() => pageErrors).toEqual([expected])
      expect(pageErrors.shift()).toBe(expected)
    }
  })
}

test('a cold chat and a focused contact share one script and send independent tokens', async ({ page, baseURL }) => {
  const { prompt, email, message, send, downloads, release, calls, posts } = await open(page, baseURL, 'it')

  try {
    await prompt.click()
    await expect(page.locator('#ask-guard')).toBeAttached()
    await email.fill('visitor@example.test')
    await message.fill('Test')
    await expect(page.locator('#contact-guard')).toBeAttached()
    await expect.poll(() => downloads.length).toBe(1)
    expect(posts).toEqual([])
  } finally {
    release()
  }

  await expect.poll(calls).toEqual(['render ask-guard light 1', 'reset 1', 'execute 1', 'render contact-guard light 2'])
  await send.press('Enter')
  await expect.poll(calls).toContain('execute 2')
  await page.evaluate(() => window.challenges.options[1]?.callback('contact-only'))
  await expect(email).toHaveValue('')
  expect(posts).toEqual(['mail contact-only'])
  await page.evaluate(() => window.challenges.options[0]?.callback('chat-only'))
  await expect(page.getByRole('log')).toContainText('Received')
  expect(posts).toEqual(['mail contact-only', 'chat chat-only'])
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await expect
    .poll(calls)
    .toEqual([
      'render ask-guard light 1',
      'reset 1',
      'execute 1',
      'render contact-guard light 2',
      'reset 2',
      'execute 2',
      'remove 2',
      'render contact-guard dark 3',
      'remove 1',
      'render ask-guard dark 4',
    ])
  expect(downloads).toHaveLength(1)
  await audit(page)
})

for (const error of ['error-callback', 'expired-callback', 'timeout-callback', 'empty-token', 'no-id'] as const) {
  test(`${error} blocks sending until a manual retry obtains a fresh token`, async ({ page, baseURL }) => {
    const { prompt, question, calls, release, posts, downloads } = await open(page, baseURL, 'en')
    release(error === 'no-id' ? 'no-id' : 'ready')
    await prompt.press('Enter')

    if (error !== 'no-id') {
      await expect.poll(calls).toContain('execute 1')
      await page.evaluate((event) => {
        const options = window.challenges.options[0]

        if (event === 'empty-token') {
          return options?.callback(' ')
        }

        options?.[event]()
      }, error)
    }

    const log = page.getByRole('log')
    await expect(log).toContainText(getTranslations('en').errors.security)
    expect(posts).toEqual([])
    expect(await calls()).toEqual(
      error === 'no-id'
        ? ['render ask-guard light 1']
        : ['render ask-guard light 1', 'reset 1', 'execute 1', 'remove 1']
    )
    await question.fill('Retry')
    await question.press('Enter')
    await expect.poll(calls).toContain('execute 2')
    await page.evaluate(() => {
      window.challenges.options[0]?.callback('late')
      window.challenges.options[1]?.callback('fresh')
    })
    await expect(log).toContainText('Received')
    expect(posts).toEqual(['chat fresh'])
    expect(downloads).toHaveLength(1)
    await audit(page)
  })
}

test('a failed script is replaced only on the next submission', async ({ page, baseURL }) => {
  const { prompt, question, downloads, release, calls, posts } = await open(page, baseURL, 'it')

  try {
    await prompt.press('Enter')
    await expect.poll(() => downloads.length).toBe(1)
    await page.locator('#cf-turnstile-script').dispatchEvent('error')
    await expect(page.getByRole('log')).toContainText(getTranslations('it').errors.security)
    await expect(page.locator('#cf-turnstile-script')).toHaveCount(0)
    expect(posts).toEqual([])
  } finally {
    release('empty')
  }

  await question.fill('Retry')
  expect(downloads).toHaveLength(1)
  await question.press('Enter')
  await expect.poll(calls).toContain('execute 1')
  await page.evaluate(() => window.challenges.options[0]?.callback('fresh'))
  await expect(page.getByRole('log')).toContainText('Received')
  expect(posts).toEqual(['chat fresh'])
  expect(downloads).toHaveLength(2)
  await audit(page)
})

test('changing theme before load releases both forms and reuses the pending script', async ({ page, baseURL }) => {
  const { question, email, downloads, release, calls, posts } = await open(page, baseURL, 'it')

  try {
    await question.fill('Interrupted')
    await question.press('Enter')
    await email.focus()
    await expect(page.locator('[data-part="guard"]')).toHaveCount(2)
    const removed = await page.locator('#cf-turnstile-script').evaluateHandle((script) => {
      const events: string[] = []
      const target: EventTarget = script
      const remove = target.removeEventListener.bind(target)
      target.removeEventListener = (name, listener, options) => {
        events.push(name)
        remove(name, listener, options)
      }

      return { events, script }
    })
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
    await expect.poll(() => removed.evaluate((state) => state.events)).toEqual(['load', 'error', 'load', 'error'])
    expect(await removed.evaluate((state) => state.script.isConnected)).toBe(true)
  } finally {
    release()
  }

  await expect.poll(calls).toEqual(['render contact-guard dark 1', 'render ask-guard dark 2'])
  await expect(page.getByRole('log')).toContainText(getTranslations('it').errors.security)
  expect(downloads).toHaveLength(1)
  expect(posts).toEqual([])
  await question.fill('Test')
  await question.press('Enter')
  await expect.poll(calls).toContain('execute 2')
  await page.evaluate(() => window.challenges.options[1]?.callback('dark'))
  await expect(page.getByRole('log')).toContainText('Received')
  await question.fill('Again')
  await question.press('Enter')
  await expect
    .poll(calls)
    .toEqual(['render contact-guard dark 1', 'render ask-guard dark 2', 'reset 2', 'execute 2', 'reset 2', 'execute 2'])
  await page.evaluate(() => window.challenges.options[1]?.callback('second'))
  await expect(page.getByRole('log').getByText('Received')).toHaveCount(2)
  expect(posts).toEqual(['chat dark', 'chat second'])
  await audit(page)
})

test('the 15 s load limit and 30 s answer limit block late tokens and permit a manual retry', async ({
  page,
  baseURL,
}) => {
  await page.clock.install()
  const { email, message, send, downloads, release, calls, posts } = await open(page, baseURL, 'en')
  const sending = page.getByRole('button', { name: getTranslations('en').contact.sending, exact: true })
  await email.fill('visitor@example.test')
  await message.fill('Test')
  await page.clock.pauseAt(new Date(Date.now() + 60_000))

  try {
    await send.press('Enter')
    await expect.poll(() => downloads.length).toBe(1)
    await page.clock.fastForward(14_999)
    await expect(sending).toBeDisabled()
    await page.clock.fastForward(1)
    await expect(send).toBeEnabled()
    await expect(message).toHaveValue('Test')
    await expect(page.locator('#cf-turnstile-script')).toHaveCount(0)
    expect(posts).toEqual([])
  } finally {
    release('empty')
  }

  await send.press('Enter')
  await expect.poll(calls).toContain('execute 1')
  await page.clock.fastForward(29_999)
  await expect(sending).toBeDisabled()
  await page.clock.fastForward(1)
  await expect(send).toBeEnabled()
  await expect(message).toHaveValue('Test')
  expect(posts).toEqual([])
  await page.clock.resume()
  await send.press('Enter')
  await expect.poll(calls).toContain('execute 2')
  await page.evaluate(() => {
    window.challenges.options[0]?.callback('late')
    window.challenges.options[1]?.callback('fresh')
  })
  await expect(message).toHaveValue('')
  expect(posts).toEqual(['mail fresh'])
  expect(downloads).toHaveLength(2)
  await audit(page)
})

test('a chat timeout leaves the later contact submission on the same download', async ({ page, baseURL }) => {
  await page.clock.install()
  const { prompt, email, message, send, downloads, release, calls, posts } = await open(page, baseURL, 'en')
  const sending = page.getByRole('button', { name: getTranslations('en').contact.sending, exact: true })
  await page.clock.pauseAt(new Date(Date.now() + 60_000))

  try {
    await prompt.press('Enter')
    await expect.poll(() => downloads.length).toBe(1)
    await email.fill('visitor@example.test')
    await message.fill('Test')
    await page.clock.fastForward(5_000)
    await send.press('Enter')
    await expect(sending).toBeDisabled()

    // At 15 seconds only the chat has reached its deadline.
    await page.clock.fastForward(10_000)
    await expect(page.getByRole('log')).toContainText(getTranslations('en').errors.security)
    await expect(sending).toBeDisabled()
    await expect(page.locator('#cf-turnstile-script')).toHaveCount(1)
    expect(posts).toEqual([])
    await page.clock.fastForward(4_999)
  } finally {
    release()
  }

  await expect.poll(calls).toEqual(['render contact-guard light 1', 'reset 1', 'execute 1'])
  await page.clock.fastForward(29_999)
  await expect(sending).toBeDisabled()
  await page.evaluate(() => window.challenges.options[0]?.callback('fresh'))
  await page.clock.resume()
  await expect(message).toHaveValue('')
  expect(posts).toEqual(['mail fresh'])
  expect(downloads).toHaveLength(1)
  await audit(page)
})

test('contact keeps a blank draft and requests a proof only after correction', async ({ page, baseURL }) => {
  const { email, message, send, release, calls, posts } = await open(page, baseURL, 'en')
  release()
  await email.fill('visitor@example.test')
  await message.fill('   ')
  await send.press('Enter')
  await expect(page.getByText(getTranslations('en').errors.invalid, { exact: true })).toBeVisible()
  await expect(message).toHaveValue('   ')
  await expect(email).toHaveValue('visitor@example.test')
  expect(await calls()).not.toContain('execute 1')
  expect(posts).toEqual([])

  await message.fill('Corrected draft')
  await send.press('Enter')
  await expect.poll(calls).toContain('execute 1')
  await page.evaluate(() => window.challenges.options[0]?.callback('proof'))
  await expect(message).toHaveValue('')
  expect(posts).toEqual(['mail proof'])
})

test('contact uses the current language when the reply arrives', async ({ page, baseURL }) => {
  const { email, message, send, release, calls } = await open(page, baseURL, 'it')
  const reply = Promise.withResolvers<void>()
  const ids: unknown[] = []
  await page.route('**/api/contact', async (route) => {
    const request = route.request()
    const form = await new Response(request.postData(), { headers: request.headers() }).formData()
    ids.push(form.get('submissionId'))
    await reply.promise
    await route.fulfill({ json: { error: 'uncertain' } })
  })
  release()
  await email.fill('visitor@example.test')
  await message.fill('Draft')
  await send.press('Enter')
  await expect.poll(calls).toContain('execute 1')
  const sent = page.waitForRequest('**/api/contact')
  await page.evaluate(() => window.challenges.options[0]?.callback('proof'))
  await sent
  await page.locator('header button[lang="en"]').first().press('Enter')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  reply.resolve()
  await expect(page.getByText(getTranslations('en').errors.uncertain, { exact: true })).toBeVisible()
  const draft = page.locator('#contact-message')
  await expect(draft).toHaveValue('Draft')
  await page.locator('[data-part="contact-form"] button[type="submit"]').press('Enter')
  await expect.poll(async () => (await calls()).filter((call) => call.startsWith('execute '))).toHaveLength(2)
  await page.evaluate(() => window.challenges.options.at(-1)?.callback('second-proof'))
  await expect.poll(() => ids.length).toBe(2)
  expect(ids[0]).toBeTruthy()
  expect(ids[1]).toBe(ids[0])
})
