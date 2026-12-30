/**
 * FILE: site-equivalence.browser.test.ts
 * USAGE: Run in the browser DOM project.
 * SCOPE: Theme, consent and the site's actual visit adapter.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import firstPaint from '../../public/theme.js?raw'
import { CONSENT_COOKIE } from '../../src/lib/consent-policy'
import { CONSENT_DELAY_MS, watchVisitConsent } from '../../src/lib/consent-state'
import { applyDocumentTheme, createThemePreference, THEME_KEY } from '../../src/lib/theme-preference'
import { forgetVisits } from '../../src/lib/visits'
import { site, start, themeCss } from './site-equivalence.fixture'

let language: string
const root = document.documentElement
const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
  async () => new Response(null, { status: 204 })
)
const drain = () => navigator.locks.request('visit-cookies', () => undefined)
const methods = () => request.mock.calls.map(([, options]) => options.method)
const originalUrl = location.href
const originalState = history.state
const originalLang = root.lang
const originalTheme = root.dataset['theme']
const previousCookie = document.cookie.split('; ').find((entry) => entry.startsWith(CONSENT_COOKIE + '='))
const saved = localStorage.getItem(THEME_KEY)
const sheets = [...document.adoptedStyleSheets]
const main = document.createElement('main')
const panel = document.createElement('aside')
const meta = document.createElement('meta')
let consent: ReturnType<typeof watchVisitConsent>

function clearConsent() {
  document.cookie = CONSENT_COOKIE + '=; Path=/; Max-Age=0'
}

/* Restore the consent panel and native theme before each scenario. */
beforeEach(() => {
  clearConsent()
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.stubGlobal('fetch', request.mockClear())
  history.replaceState(null, '', site.path + '?utm_source=launch&trace=private#private')
  root.lang = 'it'
  language = 'it'

  if (themeCss) {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(themeCss)
    document.adoptedStyleSheets = [...sheets, sheet]
  }

  applyDocumentTheme('light')
  panel.id = 'consent'
  panel.dataset['part'] = 'consent'
  const section = document.createElement('section')
  section.dataset['chapter'] = 'home'
  main.replaceChildren(section, panel)
  document.body.append(main)
  consent = watchVisitConsent((lost) => start(() => language, lost), forgetVisits, vi.fn())
})

afterEach(async () => {
  consent.dispose()
  await drain()
  main.remove()
  panel.replaceChildren()
  meta.remove()
  clearConsent()

  if (previousCookie) {
    document.cookie = previousCookie + '; Path=/'
  }

  history.replaceState(originalState, '', originalUrl)
  root.lang = originalLang
  document.adoptedStyleSheets = sheets

  if (originalTheme === undefined) {
    delete root.dataset['theme']
  } else {
    root.dataset['theme'] = originalTheme
  }

  if (saved === null) {
    localStorage.removeItem(THEME_KEY)
  } else {
    localStorage.setItem(THEME_KEY, saved)
  }

  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

/* Browser behavior across consent and theme changes. */
describe('site DOM equivalence', () => {
  it('keeps the initial theme through hydration and follows preference changes', () => {
    meta.name = 'theme-color'
    meta.dataset['light'] = '#ffffff'
    meta.dataset['dark'] = '#000000'
    document.head.append(meta)
    localStorage.setItem(THEME_KEY, 'dark')

    if (site.mode === 'server') {
      root.dataset['theme'] = 'dark'
    }

    const script = document.createElement('script')
    script.dataset['themeMode'] = site.mode
    script.textContent = firstPaint
    document.head.append(script)
    script.remove()
    expect(root.dataset['theme']).toBe('dark')
    expect(meta.content).toBe('#000000')
    const preference = createThemePreference('auto')

    const sync = () => {
      const current = preference.getSnapshot()
      applyDocumentTheme(current === 'auto' ? null : current)
    }

    const unsubscribe = preference.subscribe(sync)

    try {
      sync()
      expect(root.dataset['theme']).toBe('dark')
      expect(meta.content).toBe('#000000')
      localStorage.setItem(THEME_KEY, 'light')
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: THEME_KEY,
          newValue: 'light',
          storageArea: localStorage,
        })
      )
      expect(root.dataset['theme']).toBe('light')
      expect(meta.content).toBe('#ffffff')
      expect(request).not.toHaveBeenCalled()
    } finally {
      unsubscribe()
    }
  })

  it('tracks only after consent, excludes consent clicks and deletes once on withdrawal', async () => {
    const show = vi.fn()
    consent.ask(show)
    vi.advanceTimersByTime(CONSENT_DELAY_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledOnce()
    await drain()
    expect(request).not.toHaveBeenCalled()
    consent.choose('yes')
    consent.choose('yes')
    await drain()
    expect(methods()).toEqual(['POST'])
    const base = { page: site.page, [site.language]: 'it', source: 'launch' }
    expect(request.mock.calls[0]?.[0]).toBe('/api/visits')
    expect(JSON.parse(String(request.mock.calls[0]?.[1].body))).toEqual({
      ...base,
      theme: 'light',
      events: [{ kind: 'open', name: site.page }],
    })
    language = 'en'
    applyDocumentTheme('dark')
    const link = document.createElement('a')
    link.href = site.href + '?trace=private#private'
    link.addEventListener('click', (event) => event.preventDefault())
    const child = link.appendChild(document.createElement('span'))
    panel.append(link)
    child.click()
    main.append(link)
    child.click()
    vi.advanceTimersByTime(15_000)
    await drain()
    expect(methods()).toEqual(['POST', 'POST'])
    expect(JSON.parse(String(request.mock.calls[1]?.[1].body))).toEqual({
      ...base,
      [site.language]: 'en',
      theme: site.theme,
      events: [
        { kind: 'click', name: site.click, place: site.place },
        { kind: 'view', name: site.place, seconds: 15 },
      ],
    })
    consent.choose('no')
    consent.choose('no')
    child.click()
    vi.advanceTimersByTime(30_000)
    await drain()
    expect(methods()).toEqual(['POST', 'POST', 'DELETE'])
    expect(request.mock.calls[2]?.[0]).toBe('/api/visits')
    expect(request.mock.calls[2]?.[1].body).toBeUndefined()
  })

  it('honors a saved refusal and starts only after a new explicit choice', async () => {
    document.cookie = CONSENT_COOKIE + '=no; Path=/'
    const show = vi.fn()
    consent.ask(show)
    vi.advanceTimersByTime(30_000)
    await drain()
    expect(show).not.toHaveBeenCalled()
    expect(methods()).toEqual([])
    consent.choose('yes')
    await drain()
    expect(methods()).toEqual(['POST'])
  })

  it('drops queued events if consent is revoked before the cookie lock is released', async () => {
    await navigator.locks.request('visit-cookies', () => {
      consent.choose('yes')
      consent.choose('no')
    })
    await drain()
    expect(methods()).toEqual(['DELETE'])
  })

  it('stops after withdrawal in another tab without repeating its deletion', async () => {
    consent.choose('yes')
    await drain()
    expect(methods()).toEqual(['POST'])
    document.cookie = CONSENT_COOKIE + '=no; Path=/'
    window.dispatchEvent(new Event('focus'))
    vi.advanceTimersByTime(30_000)
    await drain()
    expect(methods()).toEqual(['POST'])
  })
})
