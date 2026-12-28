import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import Consent from '../../src/components/consent'
import { dictionary } from '../../src/i18n'
import { CONSENT_DELAY_MS } from '../../src/lib/consent-state'
import { CONSENT_COOKIE } from '../../src/lib/consent-policy'

const { start, stop, forget } = vi.hoisted(() => {
  const stop = vi.fn()

  return { start: vi.fn(() => stop), stop, forget: vi.fn(async () => undefined) }
})

vi.mock('@/lib/track', () => ({ startTracking: start, forgetVisits: forget }))
vi.mock('@/contexts/language-context', () => ({ useLanguage: () => ({ lang: 'it', t: dictionary.it }) }))

function clearChoice() {
  document.cookie = CONSENT_COOKIE + '=; Path=/; Max-Age=0'
}

afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
  clearChoice()
})

it('asks before tracking and lets a returning visitor revoke the choice', () => {
  clearChoice()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const target = document.createElement('section')
  document.body.append(target)
  const root = createRoot(target)

  try {
    flushSync(() => root.render(createElement(Consent)))
    const panel = target.querySelector<HTMLElement>('#consent')!
    expect(panel.matches(':popover-open')).toBe(false)
    vi.advanceTimersByTime(CONSENT_DELAY_MS - 1)
    expect(panel.matches(':popover-open')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(panel.matches(':popover-open')).toBe(true)
    expect(start).not.toHaveBeenCalled()
    const [no, yes] = Array.from(panel.querySelectorAll('button'))
    expect(yes?.textContent).toBe(dictionary.it.consent.yes)
    flushSync(() => yes!.click())
    expect(start).toHaveBeenCalledOnce()
    expect(panel.matches(':popover-open')).toBe(false)
    panel.showPopover()
    expect(panel.textContent).toContain(dictionary.it.consent.now.yes)
    flushSync(() => no!.click())
    expect(stop).toHaveBeenCalledOnce()
    expect(forget).toHaveBeenCalledOnce()
    expect(panel.matches(':popover-open')).toBe(false)
  } finally {
    root.unmount()
    target.remove()
  }
})
