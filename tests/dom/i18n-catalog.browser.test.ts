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
  vi.spyOn(document, 'cookie', 'get').mockReturnValue('consent=yes')
  const cookie = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined)
  calls.send.mockResolvedValue(new Response(null, { status: 204 }))
  const island = document.body.appendChild(document.createElement('div'))
  document.documentElement.lang = 'it'
  island.dataset.scene = 'home'
  let stop: (() => void) | undefined

  try {
    const { startVisits } = await import('../../src/lib/visits')
    const { stableName } = await import('../../src/lib/visit-batch')
    const { places } = await import('../../src/lib/visit-labels')
    const { bindLanguage } = await import('../../src/layouts/language')
    const { getTranslations, loadLanguage } = await import('../../src/i18n')
    const { getHomeHead } = await import('../../src/lib/seo')
    const button = island.appendChild(document.createElement('button'))
    let lang: 'it' | 'en' = 'it'
    let path = '/it'
    const link = island.appendChild(document.createElement('template'))
    Object.assign(link.dataset, { languageLink: '', it: '/it', en: '/en' })
    button.textContent = getTranslations(lang).contact.send
    const { change: choose } = bindLanguage(
      () => lang,
      () => path,
      (next, target) => {
        lang = next
        path = target
        button.textContent = getTranslations(lang).contact.send
      }
    )
    expect(island.textContent).toBe('Invia messaggio')
    stop = startVisits()
    button.click()
    expect(stableName(getTranslations('it').ask.chips[3] ?? '')).toBe('Is he available?')
    expect(places.has('projects: AI agents')).toBe(true)
    expect(getHomeHead('it').description).toBe(getTranslations('it').seo.description)
    expect(calls.english).not.toHaveBeenCalled()

    void choose('en')
    button.click()
    void choose('it')
    await loadLanguage('en')
    expect(calls.decode).not.toHaveBeenCalled()
    expect(cookie).not.toHaveBeenCalled()
    expect(calls.history).not.toHaveBeenCalled()
    expect(document.documentElement.lang).toBe('it')

    await choose('en')
    expect(island.textContent).toBe('Send message')
    expect(document.documentElement.lang).toBe('en')
    expect(calls.history).toHaveBeenLastCalledWith('/en' + window.location.search + window.location.hash, 'replace')
    expect(calls.head).toHaveBeenLastCalledWith('/en', 'en')
    expect(getHomeHead('en').description).toBe(getTranslations('en').seo.description)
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
    await choose('it')
    expect(island.textContent).toBe('Invia messaggio')
    expect(calls.english).toHaveBeenCalledOnce()
  } finally {
    stop?.()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    island.remove()
    document.documentElement.lang = previous
  }
})
