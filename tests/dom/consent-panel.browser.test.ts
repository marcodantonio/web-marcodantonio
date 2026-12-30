import { afterEach, expect, it, vi } from 'vitest'
import { bindConsent } from '../../src/components/consent'
import { loadLanguage, getTranslations } from '../../src/i18n'

import { CONSENT_DELAY_MS } from '../../src/lib/consent-state'
import { CONSENT_COOKIE } from '../../src/lib/consent-policy'

await Promise.all([loadLanguage('en'), loadLanguage('it')])

const { start, stop, forget } = vi.hoisted(() => {
  const stop = vi.fn()

  return { start: vi.fn(() => stop), stop, forget: vi.fn(async () => undefined) }
})

vi.mock('@/lib/visits', () => ({ startVisits: start, forgetVisits: forget }))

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
  const consent = document.createElement('aside')
  consent.id = 'consent'
  consent.dataset.part = 'consent'
  consent.popover = 'manual'
  const p = document.createElement('p')
  const status = document.createElement('span')
  status.dataset.choiceStatus = ''
  p.append(' ', status, document.createElement('a'))
  consent.append(document.createElement('h2'), p)

  for (const choice of ['no', 'yes']) {
    const button = document.createElement('button')
    button.value = choice
    consent.append(button)
  }

  target.append(consent)
  const controls = bindConsent(() => 'it')

  try {
    const panel = target.querySelector<HTMLElement>('#consent')!
    expect(panel.matches(':popover-open')).toBe(false)
    vi.advanceTimersByTime(CONSENT_DELAY_MS - 1)
    expect(panel.matches(':popover-open')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(panel.matches(':popover-open')).toBe(true)
    expect(start).not.toHaveBeenCalled()
    const [no, yes] = Array.from(panel.querySelectorAll('button'))
    expect(yes?.textContent).toBe(getTranslations('it').consent.yes)
    yes!.click()
    expect(start).toHaveBeenCalledOnce()
    expect(panel.matches(':popover-open')).toBe(false)
    panel.showPopover()
    expect(panel.textContent).toContain(getTranslations('it').consent.now.yes)
    no!.click()
    expect(stop).toHaveBeenCalledOnce()
    expect(forget).toHaveBeenCalledOnce()
    expect(panel.matches(':popover-open')).toBe(false)
  } finally {
    controls.dispose()
    target.remove()
  }
})
