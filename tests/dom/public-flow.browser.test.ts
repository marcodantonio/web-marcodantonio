import { syncNavigation } from '../../src/lib/document-navigation'
import { expect, it, vi } from 'vitest'
import { localDestination, writeHistory } from '../../src/lib/browser-navigation'
import { CONSENT_COOKIE, readChoice } from '../../src/lib/consent-policy'
import { markVisitRemoval, visitRemovalPending, watchVisitConsent } from '../../src/lib/consent-state'
import { parseVisitData } from '../../src/lib/visit-data'
import { createVisitClient, revokeVisits } from '../../src/lib/visit-tracking'

const rules = { languages: ['it', 'en'], matchPage: true } as const
const drain = () => navigator.locks.request('visit-cookies', () => undefined)
const clearChoice = () => {
  document.cookie = CONSENT_COOKIE + '=; Path=/; Max-Age=0'
}

async function journey({ hideFirst, failOnce }: { hideFirst: boolean; failOnce: boolean }) {
  const calls: { url: string; options: RequestInit }[] = []
  const methods = () => calls.map(({ options }) => options.method)
  let failDelete = failOnce
  const client = createVisitClient((url, options) => {
    calls.push({ url, options })
    const failed = options.method === 'DELETE' && failDelete

    if (failed) {
      failDelete = false
    }

    return Promise.resolve(new Response(null, { status: failed ? 503 : 204 }))
  }, rules)

  function mount() {
    return watchVisitConsent(
      (onConsentLost) =>
        client.start({
          page: () => location.pathname,
          language: () => 'it',
          theme: () => 'light',
          nameOf(target) {
            const anchor = target.closest('a[href]')

            return anchor instanceof HTMLAnchorElement ? localDestination(anchor.href).pathname : undefined
          },
          onConsentLost,
        }),
      client.forget,
      () => undefined
    )
  }

  clearChoice()
  writeHistory('/home?utm_source=launch&trace=private#private', 'replace')
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const link = document.body.appendChild(document.createElement('a'))
  const label = link.appendChild(document.createElement('span'))
  link.href = '/details?utm_source=launch&trace=private#private'
  link.addEventListener('click', (event) => event.preventDefault())
  let consent = mount()

  try {
    consent.refresh()
    label.click()
    vi.advanceTimersByTime(15_000)
    await drain()
    expect(calls).toHaveLength(0)

    consent.choose('yes')
    await drain()
    expect(methods()).toEqual(['POST'])
    label.click()
    vi.advanceTimersByTime(2000)

    if (hideFirst) {
      hidden.mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
    }

    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    consent.dispose()
    writeHistory(link.href, 'replace')
    hidden.mockReturnValue(false)
    consent = mount()
    consent.refresh()
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    window.dispatchEvent(new Event('focus'))
    await drain()
    expect(methods()).toEqual(['POST', 'POST', 'POST'])

    // Revocation must discard the unflushed click and the partial view together.
    link.href = '/discarded'
    label.click()
    vi.advanceTimersByTime(3000)
    consent.choose('no')
    consent.dispose()
    await drain()
    expect(readChoice(document.cookie)).toBe('no')
    expect(visitRemovalPending()).toBe(failOnce)
    label.click()
    vi.advanceTimersByTime(15_000)
    await drain()
    expect(methods()).toEqual(['POST', 'POST', 'POST', 'DELETE'])

    writeHistory('/return?utm_source=launch', 'replace')
    consent = mount()
    consent.choose('yes')
    await drain()
    expect(visitRemovalPending()).toBe(false)
    vi.advanceTimersByTime(15_000)
    await drain()
    expect(methods()).toEqual(['POST', 'POST', 'POST', 'DELETE', ...(failOnce ? ['DELETE'] : []), 'POST', 'POST'])

    return calls.flatMap(({ url, options }) => {
      expect(url).toBe('/api/visits')

      if (options.method === 'DELETE') {
        expect(options.body).toBeUndefined()

        return []
      }

      const payload: unknown = JSON.parse(String(options.body))
      expect(parseVisitData(payload, rules)).toBeDefined()

      return [payload]
    })
  } finally {
    consent.dispose()
    link.remove()
    hidden.mockRestore()
  }
}

it('preserves the public visit trace across overlapping navigation signals and a failed revocation', async () => {
  const original = location.href
  const saved = document.cookie.split('; ').find((entry) => entry.startsWith(CONSENT_COOKIE + '='))
  const pending = visitRemovalPending()
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })

  try {
    markVisitRemoval(false)
    const baseline = await journey({ hideFirst: false, failOnce: false })
    const dimensions = { language: 'it', theme: 'light', source: 'launch' }
    expect(baseline).toStrictEqual([
      { ...dimensions, page: '/home', events: [{ kind: 'open', name: '/home' }] },
      {
        ...dimensions,
        page: '/home',
        events: [
          { kind: 'click', name: '/details', place: '/home' },
          { kind: 'view', name: '/home', seconds: 2 },
        ],
      },
      { ...dimensions, page: '/details', events: [{ kind: 'open', name: '/details' }] },
      { ...dimensions, page: '/return', events: [{ kind: 'open', name: '/return' }] },
      { ...dimensions, page: '/return', events: [{ kind: 'view', name: '/return', seconds: 15 }] },
    ])

    for (const variant of [
      { hideFirst: true, failOnce: false },
      { hideFirst: false, failOnce: true },
      { hideFirst: true, failOnce: true },
    ]) {
      expect(await journey(variant), JSON.stringify(variant)).toStrictEqual(baseline)
    }
  } finally {
    vi.useRealTimers()
    await revokeVisits(() => Promise.resolve(new Response(null, { status: 204 })))
    markVisitRemoval(pending)
    writeHistory(original, 'replace')
    clearChoice()

    if (saved) {
      document.cookie = saved + '; Path=/'
    }
  }
})

it.each(['/it', '/it/'])('marks the local page or section for %s and clears stale navigation state', (path) => {
  const header = document.createElement('header')
  const link = document.createElement('a')
  header.append(link)
  const current = new URL(path + '?token=hidden#about', 'https://example.test')
  link.href = 'https://example.test/it'
  syncNavigation(header, current)
  expect(link.getAttribute('aria-current')).toBe('page')
  link.href += '#about'
  syncNavigation(header, current)
  expect(link.getAttribute('aria-current')).toBe('location')
  link.href = 'https://other.test/it'
  syncNavigation(header, current)
  expect(link.hasAttribute('aria-current')).toBe(false)
})
