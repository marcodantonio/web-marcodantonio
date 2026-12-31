import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CONSENT_COOKIE } from '../../src/lib/consent-policy'
import { maxVisitEvents, maxVisitText } from '../../src/lib/visit-data'
import { createVisitClient, revokeVisits, startSiteVisits, startVisitTracking } from '../../src/lib/visit-tracking'

const labels = { sourceNow: () => '', placeNow: () => 'home', nameOf: () => 'details' }
type Send = Parameters<typeof startVisitTracking>[0]['send']
const ok = async () => new Response(null, { status: 204 })
const drain = () => navigator.locks.request('visit-cookies', () => undefined)
const click = () => document.body.dispatchEvent(new Event('click'))
let stop: (() => void) | undefined
let consent = true
let hidden = false

beforeEach(() => {
  consent = true
  hidden = false
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.spyOn(document, 'cookie', 'get').mockImplementation(() => (consent ? CONSENT_COOKIE + '=yes' : ''))
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden)
})

afterEach(async () => {
  stop?.()
  stop = undefined

  try {
    // Drain queued work and clear any failed removal even after an assertion failure.
    await revokeVisits(ok)
  } finally {
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})

it.each(['unavailable', 'denied'])('orders deletion behind a failed send when Web Locks are %s', async (mode) => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'locks')
  const denied = { request: () => Promise.reject(new DOMException('Denied', 'SecurityError')) }
  const order: string[] = []
  const started = Promise.withResolvers<void>()
  const send = async () => {
    order.push('sending')
    started.resolve()
    await Promise.resolve()
    order.push('failed')
    throw new Error('offline')
  }

  try {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: mode === 'denied' ? denied : undefined })
    stop = startVisitTracking({ ...labels, send })
    await started.promise
    await revokeVisits(() => {
      order.push('deleted')

      return ok()
    })
    expect(order).toEqual(['sending', 'failed', 'deleted'])
  } finally {
    if (descriptor) {
      Object.defineProperty(navigator, 'locks', descriptor)
    } else {
      Reflect.deleteProperty(navigator, 'locks')
    }
  }
})

it('never replays a rejected send after acquiring the lock', async () => {
  const send = vi.fn<Send>(ok).mockRejectedValueOnce(new Error('offline'))
  stop = startVisitTracking({ ...labels, send })
  await drain()
  expect(send).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledWith({
    source: '',
    keepalive: true,
    events: [{ kind: 'open', name: 'other' }],
  })
})

it.each(['stop', 'withdraw'])('discards an opening waiting for the lock after %s', async (action) => {
  const send = vi.fn<Send>(ok)
  await navigator.locks.request('visit-cookies', () => {
    stop = startVisitTracking({ ...labels, send })

    if (action === 'stop') {
      stop()
    } else {
      consent = false
    }
  })
  await drain()
  expect(send).not.toHaveBeenCalled()
})

it('blocks later batches after a refused retry and clears cookies only on the next opening', async () => {
  const remove = vi
    .fn(ok)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
  const send = vi.fn<Send>(ok)
  await revokeVisits(remove)
  stop = startVisitTracking({ ...labels, send })
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(remove).toHaveBeenCalledTimes(2)
  expect(send).not.toHaveBeenCalled()
  stop()

  stop = startVisitTracking({ ...labels, send })
  await drain()
  expect(remove).toHaveBeenCalledTimes(3)
  expect(send).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledWith({
    source: '',
    keepalive: true,
    events: [{ kind: 'open', name: 'other' }],
  })
})

it.each(['stop', 'withdraw'])('rechecks the opening after %s during a successful deletion retry', async (action) => {
  const send = vi.fn<Send>(ok)
  const remove = vi
    .fn(ok)
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockImplementationOnce(() => {
      if (action === 'stop') {
        stop?.()
      } else {
        consent = false
      }

      return ok()
    })

  await revokeVisits(remove)
  stop = startVisitTracking({ ...labels, send })
  await drain()
  expect(remove).toHaveBeenCalledTimes(2)
  expect(send).not.toHaveBeenCalled()
})

it.each(['click', 'tick'])('stops at the first %s without consent and drops unflushed events', async (trigger) => {
  const send = vi.fn<Send>(ok)
  const onConsentLost = vi.fn()
  stop = startVisitTracking({ ...labels, send, onConsentLost })
  await drain()
  click()
  consent = false

  if (trigger === 'click') {
    click()
  } else {
    vi.advanceTimersByTime(1000)
  }

  expect(onConsentLost).toHaveBeenCalledOnce()

  consent = true
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(send).toHaveBeenCalledOnce()
})

it('counts active seconds by label, skips hidden and idle time and resumes after activity', async () => {
  const send = vi.fn<Send>(ok)
  let place = ''
  stop = startVisitTracking({ ...labels, placeNow: () => place, send })
  vi.advanceTimersByTime(15_000)
  place = 'home'
  vi.advanceTimersByTime(2000)
  place = 'details'
  vi.advanceTimersByTime(1000)
  document.dispatchEvent(new Event('visibilitychange'))
  await drain()
  expect(send).toHaveBeenCalledOnce()

  hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(41_000)
  hidden = false
  vi.advanceTimersByTime(1000)
  await drain()
  expect(send).toHaveBeenCalledTimes(2)
  expect(send).toHaveBeenLastCalledWith({
    source: '',
    keepalive: true,
    events: [
      { kind: 'view', name: 'home', seconds: 2 },
      { kind: 'view', name: 'details', seconds: 1 },
    ],
  })

  window.dispatchEvent(new Event('keydown'))
  vi.advanceTimersByTime(1000)
  window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
  await drain()
  expect(send).toHaveBeenCalledTimes(3)
  expect(send).toHaveBeenLastCalledWith({
    source: '',
    keepalive: true,
    events: [{ kind: 'view', name: 'details', seconds: 1 }],
  })
})

it('keeps bounded clicks ahead of accumulated views on final pagehide', async () => {
  const send = vi.fn<Send>(ok)
  const name = 'x'.repeat(maxVisitText)
  const nameOf = vi.fn((): string | null => name + '!').mockReturnValueOnce(null)
  stop = startVisitTracking({ ...labels, nameOf, send })
  await drain()
  document.dispatchEvent(new Event('click'))
  click()
  vi.advanceTimersByTime(1000)

  for (let index = 0; index <= maxVisitEvents; index++) {
    click()
  }

  window.dispatchEvent(new PageTransitionEvent('pagehide'))
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(nameOf).toHaveBeenCalledTimes(maxVisitEvents + 1)
  expect(send).toHaveBeenCalledTimes(3)
  expect(send).toHaveBeenNthCalledWith(2, {
    source: '',
    keepalive: true,
    events: Array.from({ length: maxVisitEvents }, () => ({ kind: 'click', name, place: 'home' })),
  })
  expect(send).toHaveBeenLastCalledWith({
    source: '',
    keepalive: true,
    events: [{ kind: 'view', name: 'home', seconds: 1 }],
  })
})

const site = {
  nameOf: labels.nameOf,
  placeNow: labels.placeNow,
  page: () => 'home',
  language: () => 'it',
  theme: () => 'light' as const,
} as const

it('discards a blocked opening and an invalid batch without carrying either into a later send', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  let allowed = false
  let page = 'home'
  stop = startSiteVisits({ ...site, request, canSend: () => allowed, page: () => page })
  await drain()
  expect(request).not.toHaveBeenCalled()
  allowed = true
  page = 'x'.repeat(maxVisitText + 1)
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(request).not.toHaveBeenCalled()

  page = 'home'
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(request).toHaveBeenCalledOnce()
  expect(JSON.parse(String(request.mock.calls[0]![1].body))).toMatchObject({
    language: 'it',
    events: [{ kind: 'view', name: 'home', seconds: 15 }],
  })
})

it.each([
  { search: '?utm_source=Launch_2026', referrer: 'https://github.com/path', source: 'launch_2026' },
  { search: '', referrer: 'https://github.com/path?private', source: 'github.com' },
  { search: '', referrer: location.origin + '/private', source: '' },
  { search: '', referrer: '', source: '' },
])(
  'sends only public attribution without inferring clicks on opening with $referrer and $search',
  async ({ search, referrer, source }) => {
    const original = location.href
    const state = history.state
    const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
    vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer)

    try {
      history.replaceState(state, '', location.pathname + search)
      stop = startSiteVisits({ ...site, request })
      vi.advanceTimersByTime(15_000)
      await drain()
      expect(request).toHaveBeenCalledTimes(2)
      expect(JSON.parse(String(request.mock.calls[0]![1].body))).toStrictEqual({
        page: 'home',
        language: 'it',
        theme: 'light',
        source,
        events: [{ kind: 'open', name: 'home' }],
      })
      expect(JSON.parse(String(request.mock.calls[1]![1].body))).toMatchObject({
        source,
        events: [{ kind: 'view', name: 'home', seconds: 15 }],
      })
    } finally {
      history.replaceState(state, '', original)
    }
  }
)

it('freezes batch metadata before waiting for a lock and rechecks page eligibility on dispatch', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  let page = 'home'
  let language = 'IT-CH'
  let theme: 'light' | 'dark' = 'dark'
  let eligible = true
  const client = createVisitClient(request, { languages: ['it', 'en'] })

  await navigator.locks.request('visit-cookies', () => {
    stop = client.start({
      ...site,
      page: () => page,
      language: () => language,
      theme: () => theme,
      canSend: () => eligible,
    })
    page = 'gallery'
    language = 'en'
    theme = 'light'
  })
  await drain()
  expect(JSON.parse(String(request.mock.calls[0]![1].body))).toMatchObject({
    page: 'home',
    language: 'it',
    theme: 'dark',
    events: [{ kind: 'open', name: 'home' }],
  })

  await navigator.locks.request('visit-cookies', () => {
    vi.advanceTimersByTime(15_000)
    eligible = false
  })
  await drain()
  eligible = true
  language = 'fr-CA'
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(request).toHaveBeenCalledOnce()
  stop?.()
  await client.forget()
  expect(request.mock.calls.map(([, options]) => options.method)).toEqual(['POST', 'DELETE'])
})

it('invalidates a final pagehide batch even if consent returns before the lock is released', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  const client = createVisitClient(request, { languages: ['it'] })
  stop = client.start(site)
  await drain()
  await navigator.locks.request('visit-cookies', () => {
    click()
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    consent = false
    void client.forget()
    consent = true
    stop = client.start(site)
  })
  await drain()
  expect(request.mock.calls.map(([, options]) => options.method)).toEqual(['POST', 'DELETE', 'POST'])
})

it('ignores a malformed referrer without exposing it or losing the opening', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  vi.spyOn(document, 'referrer', 'get').mockReturnValue('invalid private referrer')
  stop = startSiteVisits({ ...site, request })
  await drain()
  expect(JSON.parse(String(request.mock.calls[0]![1].body)).source).toBe('other')
})

it('excludes consent launchers and their descendants before resolving a public click label', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  const nameOf = vi.fn<(target: Element) => string>(() => 'details')
  const button = document.body.appendChild(document.createElement('button'))
  button.type = 'button'
  const icon = button.appendChild(document.createElement('span'))

  try {
    stop = startSiteVisits({ ...site, request, nameOf })
    await drain()
    button.setAttribute('aria-controls', 'consent')
    icon.click()
    button.setAttribute('aria-controls', 'other visit-consent')
    icon.click()
    button.removeAttribute('aria-controls')
    button.setAttribute('popovertarget', 'consent')
    icon.click()
    expect(nameOf).not.toHaveBeenCalled()
    button.setAttribute('popovertarget', 'details')
    icon.click()
    expect(nameOf).toHaveBeenCalledExactlyOnceWith(icon)
    vi.advanceTimersByTime(15_000)
    await drain()
    expect(JSON.parse(String(request.mock.calls[1]![1].body)).events).toEqual([
      { kind: 'click', name: 'details', place: 'home' },
      { kind: 'view', name: 'home', seconds: 15 },
    ])
  } finally {
    button.remove()
  }
})

it('does not sample controls or time from an ineligible route between two public flushes', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  const nameOf = vi.fn(() => 'details')
  const placeNow = vi.fn(() => 'home')
  let eligible = true
  stop = startSiteVisits({ ...site, request, nameOf, placeNow, canSend: () => eligible })
  await drain()
  eligible = false
  click()
  vi.advanceTimersByTime(5000)
  expect(nameOf).not.toHaveBeenCalled()
  expect(placeNow).not.toHaveBeenCalled()
  eligible = true
  click()
  vi.advanceTimersByTime(10000)
  await drain()
  expect(JSON.parse(String(request.mock.calls[1]![1].body)).events).toEqual([
    { kind: 'click', name: 'details', place: 'home' },
    { kind: 'view', name: 'home', seconds: 10 },
  ])
})

it('stops the clock if a pending send discovers withdrawal before the next timer tick', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  const lost = vi.fn()

  await navigator.locks.request('visit-cookies', () => {
    stop = startSiteVisits({ ...site, request, onConsentLost: lost })
    consent = false
  })
  await drain()
  consent = true
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(lost).toHaveBeenCalledOnce()
  expect(request).not.toHaveBeenCalled()
})

it('reads document defaults and excludes consent controls', async () => {
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok)
  const client = createVisitClient(request, { languages: ['it', 'en'] })
  const root = document.documentElement
  const theme = root.dataset['theme']
  const panel = document.body.appendChild(document.createElement('aside'))
  const button = panel.appendChild(document.createElement('button'))
  const nameOf = vi.fn(() => 'public action')
  const lang = vi.spyOn(root, 'lang', 'get').mockReturnValue('it')

  try {
    root.dataset['theme'] = 'dark'
    stop = client.start({ page: () => 'home', nameOf })
    await drain()
    expect(JSON.parse(String(request.mock.calls[0]?.[1].body))).toMatchObject({
      language: 'it',
      page: 'home',
      theme: 'dark',
    })
    panel.id = 'consent'
    button.click()
    panel.removeAttribute('id')
    panel.dataset['part'] = 'visit-consent'
    button.click()
    panel.dataset['part'] = 'consent'
    button.click()
    expect(nameOf).not.toHaveBeenCalled()
    panel.removeAttribute('data-part')
    button.click()
    expect(nameOf).toHaveBeenCalledOnce()
    lang.mockReturnValue('en')
    root.dataset['theme'] = 'light'
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    await drain()
    expect(request).toHaveBeenCalledTimes(2)
    expect(JSON.parse(String(request.mock.calls[1]?.[1].body))).toMatchObject({
      language: 'en',
      theme: 'light',
      events: [{ kind: 'click', name: 'public action', place: 'home' }],
    })
  } finally {
    panel.remove()

    if (theme === undefined) {
      delete root.dataset['theme']
    } else {
      root.dataset['theme'] = theme
    }
  }
})

it.each([
  null,
  { code: 'no_consent', message: 'Denied' },
  { code: 'forbidden', message: 'Denied' },
  { error: 'no_consent' },
  { code: 'forbidden', error: 'Denied' },
  { code: 'wrong_origin', message: 'Denied' },
  { success: false, error: { code: 'NO_CONSENT', message: 'Denied' } },
])('blocks later batches after a refusal without blocking removal', async (body) => {
  const denied = body === null ? new Response(null, { status: 403 }) : Response.json(body, { status: 403 })
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok).mockResolvedValueOnce(denied)
  const client = createVisitClient(request, { languages: ['it'] })
  stop = client.start(site)
  await drain()
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(request).toHaveBeenCalledOnce()
  await client.forget()
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[1]?.[1].method).toBe('DELETE')
})

it('continues after a stale session proof, which the next request can repair', async () => {
  const stale = Response.json({ code: 'csrf_mismatch', message: 'Denied' }, { status: 403 })
  const request = vi.fn<Parameters<typeof createVisitClient>[0]>(ok).mockResolvedValueOnce(stale)
  stop = createVisitClient(request, { languages: ['it'] }).start(site)
  await drain()
  click()
  vi.advanceTimersByTime(15_000)
  await drain()
  expect(request).toHaveBeenCalledTimes(2)
})
