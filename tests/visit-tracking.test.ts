import { getEventListeners } from 'node:events'
import { mock } from 'node:test'
import { afterEach, expect, test, vi } from 'vitest'
import { watchVisitConsent } from '../src/lib/consent-state'
import { startVisitTracking } from '../src/lib/visit-tracking'
import { getTranslations } from '../src/i18n/index.ts'
import { forgetVisits, startVisits as start } from '../src/lib/visits.ts'

class Link {
  tagName = 'A'
  href = '/en/privacy'
  inPanel = false
  textContent: string | null = ''

  closest(selector: string) {
    if (selector === "[data-part='consent']") {
      return this.inPanel ? this : null
    }

    return selector === 'a, button' ? this : null
  }

  getAttribute(name: string) {
    return name === 'href' && this.tagName === 'A' ? this.href : null
  }
}

function browser() {
  vi.useFakeTimers()
  const location = new URL('https://example.test/en?utm_source=launch')
  const tab = Object.assign(new EventTarget(), { location, innerHeight: 800 })
  const root = { lang: 'en', dataset: { chapter: 'home', theme: 'dark' } }
  const position = { top: 0 }
  const projects: { matches: (selector: string) => boolean }[] = []
  const chapter = {
    dataset: root.dataset,
    getBoundingClientRect: () => position,
    querySelectorAll: (selector: string) => (selector === "[data-part='project']" ? projects : []),
  }

  const page = Object.assign(new EventTarget(), {
    cookie: 'lang=en; consent=yes; theme=dark',
    hidden: false,
    documentElement: root,
    querySelectorAll: (selector: string) => (selector === 'main [data-chapter]' ? [chapter] : []),
  })
  const request = mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 })).mock
  const batch = (index: number) => JSON.parse(String(request.calls[index].arguments[1]?.body))
  const link = new Link()
  const click = () => page.dispatchEvent(Object.defineProperty(new Event('click'), 'target', { value: link }))
  vi.stubGlobal('window', tab)
  vi.stubGlobal('document', page)
  vi.stubGlobal('Element', Link)

  return { tab, page, root, position, projects, request, batch, link, click }
}

afterEach(() => {
  mock.reset()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test.each([
  '',
  'consent=no',
  'other_consent=yes',
  'consent=yesplease',
  'consent=no; consent=yes',
  'consent=yes; consent=no',
  'consent=yes; consent=yes',
])('does not start with cookie "%s"', (cookie) => {
  const { page, tab, request } = browser()
  page.cookie = cookie
  const stop = start()
  expect(vi.getTimerCount()).toBe(0)
  expect(getEventListeners(page, 'click')).toHaveLength(0)
  expect(getEventListeners(tab, 'pagehide')).toHaveLength(0)
  expect(request.callCount()).toBe(0)
  stop()
})

test('opens once and batches captured clicks and active seconds by chapter every 15 seconds', async () => {
  const { root, request, batch, link, click } = browser()
  expect(request.callCount()).toBe(0)
  const stop = start()
  expect(request.callCount()).toBe(1)
  expect(request.calls[0].arguments).toStrictEqual([
    '/api/visits',
    {
      method: 'POST',
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      keepalive: true,
      referrerPolicy: 'origin',
      body: expect.any(String),
      headers: new Headers({ 'Content-Type': 'application/json' }),
    },
  ])
  expect(batch(0)).toStrictEqual({
    page: '/en',
    language: 'en',
    theme: 'dark',
    source: 'launch',
    events: [{ kind: 'open', name: '/en' }],
  })
  await vi.advanceTimersByTimeAsync(4_000)
  link.inPanel = true
  click()
  link.inPanel = false
  click()
  root.dataset.chapter = 'about'
  await vi.advanceTimersByTimeAsync(10_999)
  expect(request.callCount()).toBe(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(batch(1).events).toStrictEqual([
    { kind: 'click', name: '/en/privacy', place: 'home' },
    { kind: 'view', name: 'home', seconds: 4 },
    { kind: 'view', name: 'about', seconds: 11 },
  ])
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(2).events).toStrictEqual([{ kind: 'view', name: 'about', seconds: 15 }])
  stop()
})

test('skips empty space, identifies the active project and keeps mail addresses out of clicks', async () => {
  const { root, position, projects, batch, link, click } = browser()
  root.dataset.chapter = 'projects'
  root.lang = 'it'
  position.top = 401
  const stop = start()
  await vi.advanceTimersByTimeAsync(5_000)
  position.top = 400
  projects.push({ matches: (selector) => selector === "[data-state='active']" })
  link.href = 'mailto:example@example.test'
  click()
  link.tagName = 'BUTTON'
  link.textContent = 'Invia messaggio'
  click()
  await vi.advanceTimersByTimeAsync(10_000)
  const place = `projects: ${getTranslations('en').projects.items[0].short}`
  expect(batch(1)).toMatchObject({
    language: 'it',
    events: [
      { kind: 'click', name: 'mailto', place },
      { kind: 'click', name: 'Send message', place },
      { kind: 'view', name: place, seconds: 10 },
    ],
  })
  stop()
})

test('only sends allowed destinations and categories, even when a link looks like a button label', async () => {
  const { link, click, batch, request } = browser()
  const links = [
    ['/cv/en?email=private#reader', '/cv/en'],
    ['/cv/it?' + 'a'.repeat(250), '/cv/it'],
    ['/en/privacy#private', '/en/privacy'],
    ['https://github.com/marcodantonio?ref=private', 'https://github.com/marcodantonio'],
    ['#contact', '#contact'],
    ['/en#projects', '/en#projects'],
    ['/#experience', '/#experience'],
    ['MAILTO:reader@example.test?subject=private', 'mailto'],
    ['BLOB:https://example.test/private', 'blob'],
    ['https://reader:private@example.test/account', 'other'],
    ['//example.test/private', 'other'],
    ['#private', 'other'],
    ['private-code', 'other'],
    ['data:text/plain,private', 'other'],
    ['/cv/en\0private', 'other'],
  ]
  const stop = start()

  for (const [href] of links) {
    link.href = href
    click()
  }

  link.tagName = 'BUTTON'
  link.textContent = getTranslations('it').ask.chips[1]
  click()
  link.textContent = 'https://reader:private@example.test'
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(1).events).toEqual([
    ...links.map(([, name]) => ({ kind: 'click', name, place: 'home' })),
    { kind: 'click', name: getTranslations('en').ask.chips[1], place: 'home' },
    { kind: 'click', name: 'other', place: 'home' },
    { kind: 'view', name: 'home', seconds: 15 },
  ])
  expect(request.calls[1].arguments[1]?.referrerPolicy).toBe('origin')
  stop()
})

test('a link with an empty address never falls back to its visible text', async () => {
  const { link, click, batch } = browser()
  const stop = start()
  link.href = ''
  link.textContent = 'private-code'
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(1).events).toEqual([{ kind: 'view', name: 'home', seconds: 15 }])
  stop()
})

test('counts only scene clicks inside main while the stage is active and outside form fields', async () => {
  const { root, link, click, batch } = browser()
  const dataset = Object.assign(root.dataset, { stage: 'off' })
  link.tagName = 'CANVAS'
  const ancestors = new Set(['main'])
  link.closest = (selector) => (ancestors.has(selector) ? link : null)
  const stop = start()
  click()
  dataset.stage = 'on'
  ancestors.clear()
  click()
  ancestors.add('main')
  ancestors.add('input, textarea, label')
  click()
  ancestors.delete('input, textarea, label')
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(1).events).toStrictEqual([
    { kind: 'click', name: '3D scene', place: 'home' },
    { kind: 'view', name: 'home', seconds: 15 },
  ])
  stop()
})

test('ignores unnamed buttons and uses the light palette when no theme is selected', async () => {
  const { root, link, click, batch } = browser()
  Reflect.deleteProperty(root.dataset, 'theme')
  link.tagName = 'BUTTON'
  const stop = start()
  link.textContent = '   '
  click()
  link.textContent = null
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(0).theme).toBe('light')
  expect(batch(1)).toMatchObject({
    theme: 'light',
    events: [{ kind: 'view', name: 'home', seconds: 15 }],
  })
  stop()
})

test('uses the public fallback for an active project beyond the translated catalog', async () => {
  const { root, projects, click, batch } = browser()
  root.dataset.chapter = 'projects'
  projects.push(...getTranslations('en').projects.items.map(() => ({ matches: () => false })))
  projects.push({ matches: (selector) => selector === "[data-state='active']" })
  const stop = start()
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(1).events).toStrictEqual([
    { kind: 'click', name: '/en/privacy', place: 'other' },
    { kind: 'view', name: 'other', seconds: 15 },
  ])
  stop()
})

test('keeps private pages, attribution and chapter data out of every request', async () => {
  const { tab, root, batch, click } = browser()
  tab.location.href = 'https://example.test/private?utm_source=private%40example.test#reader'
  root.dataset.chapter = 'private?email=reader'
  const stop = start()
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(batch(0)).toMatchObject({ page: 'other', source: 'other', events: [{ kind: 'open', name: 'other' }] })
  expect(batch(1)).toMatchObject({
    page: 'other',
    source: 'other',
    events: [
      { kind: 'click', name: '/en/privacy', place: 'other' },
      { kind: 'view', name: 'other', seconds: 15 },
    ],
  })
  stop()
})

test.each([
  ['', ''],
  ['https://example.test/from', ''],
  ['https://github.com/user?email=private', 'github.com'],
  ['https://private.example.test/user', 'other'],
])('categorizes the referring site before sending a visit, case %#', (referrer, source) => {
  const { page, tab, batch } = browser()
  tab.location.search = ''
  Object.assign(page, { referrer })
  const stop = start()
  expect(batch(0).source).toBe(source)
  stop()
})

test.each(['scroll', 'pointermove', 'pointerdown', 'keydown'])(
  'stops at 60 seconds of inactivity and resumes on %s',
  async (sign) => {
    const { tab, request, batch } = browser()
    const stop = start()
    await vi.advanceTimersByTimeAsync(75_000)
    expect(request.callCount()).toBe(5)
    expect(batch(4).events).toStrictEqual([{ kind: 'view', name: 'home', seconds: 14 }])
    tab.dispatchEvent(new Event(sign))
    await vi.advanceTimersByTimeAsync(15_000)
    expect(batch(5).events).toStrictEqual([{ kind: 'view', name: 'home', seconds: 15 }])
    stop()
  }
)

test('flushes once when hidden, ignores hidden time and releases the timer on final pagehide', async () => {
  const { tab, page, request, batch } = browser()
  const stop = start()
  await vi.advanceTimersByTimeAsync(2_000)
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  tab.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
  await vi.advanceTimersByTimeAsync(15_000)
  expect(request.callCount()).toBe(2)
  expect(batch(1).events).toStrictEqual([{ kind: 'view', name: 'home', seconds: 2 }])
  page.hidden = false
  page.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(3_000)
  tab.dispatchEvent(new Event('pagehide'))
  expect(batch(2).events).toStrictEqual([{ kind: 'view', name: 'home', seconds: 3 }])
  expect(vi.getTimerCount()).toBe(0)
  stop()
})

test('stop discards pending events, removes every listener and is safe to repeat', () => {
  const { tab, page, request, click } = browser()
  const stop = start()
  click()
  vi.advanceTimersByTime(1_000)
  stop()
  stop()
  expect(vi.getTimerCount()).toBe(0)

  for (const sign of ['scroll', 'pointermove', 'pointerdown', 'keydown', 'pagehide']) {
    expect(getEventListeners(tab, sign)).toHaveLength(0)
  }

  for (const sign of ['click', 'visibilitychange']) {
    expect(getEventListeners(page, sign)).toHaveLength(0)
  }

  click()
  tab.dispatchEvent(new Event('pagehide'))
  vi.advanceTimersByTime(15_000)
  expect(request.callCount()).toBe(1)
})

test('a revoked cookie blocks a pending batch even before the page calls stop', async () => {
  const { page, tab, request, click } = browser()
  const stop = start()
  click()
  vi.advanceTimersByTime(4_000)
  page.cookie = 'consent=no'
  await forgetVisits()
  page.hidden = true
  page.dispatchEvent(new Event('visibilitychange'))
  tab.dispatchEvent(new Event('pagehide'))
  vi.advanceTimersByTime(30_000)
  expect(request.callCount()).toBe(2)
  expect(request.calls[1].arguments).toStrictEqual([
    '/api/visits',
    {
      method: 'DELETE',
      body: null,
      headers: new Headers(),
      keepalive: true,
      referrerPolicy: 'origin',
      credentials: 'same-origin',
      mode: 'same-origin',
      redirect: 'error',
    },
  ])
  expect(vi.getTimerCount()).toBe(0)
  stop()
})

test('revocation waits for the opening response and its cookies, even after stop', async () => {
  const { page, request, click } = browser()
  const opened = Promise.withResolvers<Response>()
  let visitor = false
  let deleted = false
  request.mockImplementation(async (_url, init) => {
    if (init?.method === 'DELETE') {
      deleted = visitor
      visitor = false

      return new Response(null, { status: 204 })
    }

    const response = await opened.promise
    visitor = true

    return response
  })
  const stop = start()
  click()
  page.cookie = 'consent=no'
  stop()
  const removal = forgetVisits()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.callCount()).toBe(1)
  opened.resolve(new Response(null, { status: 204 }))
  await removal
  expect(deleted).toBe(true)
  expect(visitor).toBe(false)
  expect(request.callCount()).toBe(2)
  expect(request.calls[1].arguments[1]?.method).toBe('DELETE')
})

test('a new yes waits for the previous DELETE to clear the visit cookies', async () => {
  const { page, request, batch } = browser()
  const cleared = Promise.withResolvers<Response>()
  page.cookie = 'consent=no'
  request.mockImplementationOnce(() => cleared.promise)
  const removal = forgetVisits()
  page.cookie = 'consent=yes'
  const stop = start()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.callCount()).toBe(1)
  cleared.resolve(new Response(null, { status: 204 }))
  await removal
  await vi.advanceTimersByTimeAsync(0)
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['DELETE', 'POST'])
  expect(batch(1).events).toEqual([{ kind: 'open', name: '/en' }])
  stop()
})

test('a failed opening request does not prevent deletion or cause a retry', async () => {
  const { page, request } = browser()
  const opened = Promise.withResolvers<Response>()
  request.mockImplementationOnce(() => opened.promise)
  const stop = start()
  page.cookie = 'consent=no'
  stop()
  const removal = forgetVisits()
  expect(request.callCount()).toBe(1)
  opened.reject(new Error('offline'))
  await removal
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['POST', 'DELETE'])
})

test('when Web Locks are denied the page still waits for an in-flight send before deletion', async () => {
  const { page, tab, request } = browser()
  Object.assign(tab, { navigator: { locks: { request: () => Promise.reject(new Error('denied')) } } })
  const opened = Promise.withResolvers<void>()
  const send = vi.fn(() => opened.promise)
  const stop = startVisitTracking({ sourceNow: () => '', placeNow: () => '', nameOf: () => null, send })
  await vi.advanceTimersByTimeAsync(0)
  expect(send).toHaveBeenCalledOnce()
  page.cookie = 'consent=no'
  stop()
  const removal = forgetVisits()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.callCount()).toBe(0)
  opened.resolve()
  await removal
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['DELETE'])
})

test('a failed POST inside a granted lock is never sent twice', async () => {
  const { tab, request } = browser()
  Object.assign(tab, { navigator: { locks: { request: (_key: string, run: () => Promise<unknown>) => run() } } })
  request.mockImplementationOnce(() => Promise.reject(new Error('offline')))
  const stop = start()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.callCount()).toBe(1)
  stop()
})

test('another tab cannot delete before the opening response sets its cookies', async () => {
  const { page, tab, request } = browser()
  const opened = Promise.withResolvers<Response>()
  const locks = new Map<string, Promise<unknown>>()
  Object.assign(tab, {
    navigator: {
      locks: {
        request(key: string, run: () => Promise<unknown>) {
          const pending = (locks.get(key) ?? Promise.resolve()).then(run)
          locks.set(key, pending)

          return pending
        },
      },
    },
  })
  vi.resetModules()
  const other = await import('../src/lib/visits.ts')
  request.mockImplementationOnce(() => opened.promise)
  const stop = start()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.callCount()).toBe(1)
  page.cookie = 'consent=no'
  const removal = other.forgetVisits()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.callCount()).toBe(1)
  opened.resolve(new Response(null, { status: 204 }))
  await removal
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['POST', 'DELETE'])
  stop()
})

test('a refused DELETE must succeed before a new visit reuses the browser', async () => {
  const { page, request } = browser()
  page.cookie = 'consent=no'
  request.mockImplementationOnce(async () => new Response(null, { status: 503 }))
  await forgetVisits()
  page.cookie = 'consent=yes'
  const stop = start()
  await vi.advanceTimersByTimeAsync(0)
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['DELETE', 'DELETE', 'POST'])
  stop()
})

test('a queued batch from before the refusal cannot cross a quick new yes', async () => {
  const { page, request, batch, click } = browser()
  const opened = Promise.withResolvers<Response>()
  request.mockImplementationOnce(() => opened.promise)
  const stop = start()
  click()
  await vi.advanceTimersByTimeAsync(15_000)
  page.cookie = 'consent=no'
  stop()
  const removal = forgetVisits()
  page.cookie = 'consent=yes'
  const finish = start()
  opened.resolve(new Response(null, { status: 204 }))
  await removal
  await vi.advanceTimersByTimeAsync(0)
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['POST', 'DELETE', 'POST'])
  expect(batch(2).events).toEqual([{ kind: 'open', name: '/en' }])
  finish()
})

test('after a failed deletion the next refusal by the server blocks every POST', async () => {
  const { page, request, click } = browser()
  page.cookie = 'consent=no'
  request.mockImplementationOnce(() => Promise.reject(new Error('offline')))
  await forgetVisits()
  request.mockImplementationOnce(async () => new Response(null, { status: 503 }))
  page.cookie = 'consent=yes'
  const stop = start()
  click()
  await vi.advanceTimersByTimeAsync(30_000)
  expect(request.calls.map(({ arguments: args }) => args[1]?.method)).toEqual(['DELETE', 'DELETE'])
  stop()
  page.cookie = 'consent=no'
  await forgetVisits()
})

test('a cookie change restarts a stopped tracker once and disposal releases all observers', async () => {
  const { page, tab, request, click, batch } = browser()
  const cookieStore = new EventTarget()
  Object.assign(tab, { cookieStore })
  const changed = vi.fn()
  const visits = watchVisitConsent((onConsentLost) => start({ onConsentLost }), forgetVisits, changed)
  visits.refresh()
  click()
  page.cookie = 'consent=no'
  await vi.advanceTimersByTimeAsync(1000)
  expect(changed).toHaveBeenLastCalledWith('no')
  expect(vi.getTimerCount()).toBe(0)
  page.cookie = 'consent=yes'
  cookieStore.dispatchEvent(new Event('change'))
  tab.dispatchEvent(new Event('pageshow'))
  page.dispatchEvent(new Event('visibilitychange'))
  expect(vi.getTimerCount()).toBe(1)
  await vi.advanceTimersByTimeAsync(15_000)
  expect(request.callCount()).toBe(3)
  expect(batch(1).events).toEqual([{ kind: 'open', name: '/en' }])
  expect(batch(2).events).toEqual([{ kind: 'view', name: 'home', seconds: 15 }])
  visits.dispose()
  expect(vi.getTimerCount()).toBe(0)
  expect(getEventListeners(tab, 'focus')).toHaveLength(0)
  expect(getEventListeners(tab, 'pageshow')).toHaveLength(0)
  expect(getEventListeners(page, 'visibilitychange')).toHaveLength(0)
  expect(getEventListeners(cookieStore, 'change')).toHaveLength(0)
})

test('a missing cookie stops the clock and a fresh visit cannot replay the previous clicks', async () => {
  const { page, request, click, batch } = browser()
  const stop = start()
  click()
  page.cookie = ''
  await vi.advanceTimersByTimeAsync(1_000)
  expect(vi.getTimerCount()).toBe(0)
  page.cookie = 'consent=yes'
  const finish = start()
  stop()
  await vi.advanceTimersByTimeAsync(15_000)
  expect(request.callCount()).toBe(3)
  expect(batch(2).events).toStrictEqual([{ kind: 'view', name: 'home', seconds: 15 }])
  finish()
})

test('a lost request does not retry and the next batch respects both event limits', async () => {
  const { request, link, click, batch } = browser()
  request.mockImplementationOnce(() => Promise.reject(new Error('offline')))
  const stop = start()
  link.tagName = 'BUTTON'
  link.textContent = 'a'.repeat(201)

  for (let index = 0; index < 51; index++) {
    click()
  }

  await vi.advanceTimersByTimeAsync(15_000)
  expect(request.callCount()).toBe(3)
  expect(batch(2).events).toEqual([{ kind: 'view', name: 'home', seconds: 15 }])
  expect(batch(1).events).toStrictEqual(Array(50).fill({ kind: 'click', name: 'a'.repeat(200), place: 'home' }))
  stop()
})
