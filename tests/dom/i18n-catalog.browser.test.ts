import { createElement, act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, test, vi } from 'vitest'

const calls = vi.hoisted(() => ({
  english: vi.fn(),
  history: vi.fn(),
  head: vi.fn(),
  send: vi.fn<(url: string, options: RequestInit) => Promise<Response>>(),
  decode: vi.fn((change: () => void) => change()),
}))

vi.mock('../../src/i18n/en.ts', async (original) => {
  calls.english()

  return original<typeof import('../../src/i18n/en.ts')>()
})
vi.mock('@/lib/decode', () => ({ decodeChange: calls.decode }))
vi.mock('@/lib/browser-navigation', () => ({ localDestination: vi.fn(), writeHistory: calls.history }))
vi.mock('@/lib/update-head', () => ({ updateHead: calls.head }))
vi.mock('@/lib/visit-tracking', async (original) => {
  const { createVisitClient } = await original<typeof import('../../src/lib/visit-tracking')>()

  return {
    createVisitClient: (_request: unknown, locale: Parameters<typeof createVisitClient>[1]) =>
      createVisitClient(calls.send, locale),
  }
})

test('tracks the first Italian click without English and applies only the latest language selection', async () => {
  const previous = document.documentElement.lang
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(document, 'cookie', 'get').mockReturnValue('consent=yes')
  const cookie = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined)
  calls.send.mockResolvedValue(new Response(null, { status: 204 }))
  const island = document.body.appendChild(document.createElement('astro-island'))
  document.documentElement.lang = 'it'
  const root = createRoot(island)
  let stop: (() => void) | undefined

  try {
    const { startVisits } = await import('../../src/lib/visits')
    const { stableName } = await import('../../src/lib/visit-batch')
    const { places } = await import('../../src/lib/visit-labels')
    const { default: LanguageProvider, useLanguage } = await import('../../src/contexts/language-context')
    const { default: NavigationProvider } = await import('../../src/contexts/navigation-context')
    const { getHomeSeo, getTranslations, loadLanguage } = await import('../../src/i18n')
    const { getHomeHead } = await import('../../src/lib/seo')
    let choose: ReturnType<typeof useLanguage>['setLang'] | undefined

    function Label() {
      const { setLang, t } = useLanguage()
      choose = setLang

      return createElement('button', { type: 'button' }, t.contact.send)
    }

    const children = createElement(LanguageProvider, { initialLang: 'it', children: createElement(Label) })
    await act(async () => root.render(createElement(NavigationProvider, { path: '/', page: Label, children })))
    expect(island.textContent).toBe('Invia messaggio')
    const button = island.querySelector('button')!
    stop = startVisits()
    button.click()
    expect(stableName(getTranslations('it').ask.chips[3] ?? '')).toBe('Is he available?')
    expect(places.has('projects: AI agents')).toBe(true)
    expect(getHomeHead('it').description).toBe(getHomeSeo('it').description)
    expect(calls.english).not.toHaveBeenCalled()

    await act(async () => {
      choose?.('en')
      button.click()
      choose?.('it')
      await loadLanguage('en')
    })
    expect(calls.decode).not.toHaveBeenCalled()
    expect(cookie).not.toHaveBeenCalled()
    expect(calls.history).not.toHaveBeenCalled()
    expect(document.documentElement.lang).toBe('it')

    await act(async () => choose?.('en'))
    expect(island.textContent).toBe('Send message')
    expect(document.documentElement.lang).toBe('en')
    expect(calls.history).toHaveBeenLastCalledWith('/en' + window.location.search + window.location.hash, 'replace')
    expect(calls.head).toHaveBeenLastCalledWith('/en', 'en')
    expect(getHomeHead('en').description).toBe(getHomeSeo('en').description)
    expect(cookie).toHaveBeenLastCalledWith(expect.stringContaining('lang=en;'))
    button.click()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await navigator.locks.request('visit-cookies', () => undefined)
    expect(calls.send).toHaveBeenCalledTimes(2)
    expect(JSON.parse(String(calls.send.mock.calls[1]?.[1].body))).toMatchObject({
      language: 'en',
      events: Array.from({ length: 3 }, () => ({ kind: 'click', name: 'Send message' })),
    })
    await act(async () => choose?.('it'))
    expect(island.textContent).toBe('Invia messaggio')
    expect(calls.english).toHaveBeenCalledOnce()
  } finally {
    stop?.()
    await act(async () => root.unmount())
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    island.remove()
    document.documentElement.lang = previous
  }
})
