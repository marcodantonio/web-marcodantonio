import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { watchVisitConsent, CONSENT_DELAY_MS } from '../src/lib/consent-state'
import { forgetVisits, startVisits } from '../src/lib/visits'
vi.mock('../src/lib/visits', () => ({ forgetVisits: vi.fn(), startVisits: vi.fn() }))
const setChoice = vi.fn()
const panel = { showPopover: vi.fn() }
function observe() {
  const visits = watchVisitConsent((onConsentLost) => startVisits({ onConsentLost }), forgetVisits, setChoice)
  visits.ask(panel.showPopover, CONSENT_DELAY_MS)

  return visits
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('window', new EventTarget())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test.each([
  ['lang=it; consent=yes; theme=dark', 1],
  ['consent=no', 0],
  ['consent=yesterday', 0],
  ['', 0],
] as const)('refusal before the initial read revokes only an existing yes (%s)', (cookie, deletions) => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie }))
  const refuse = observe().choose.bind(null, 'no')
  expect(refuse).toBeDefined()
  vi.advanceTimersByTime(1199)
  refuse?.()
  expect(forgetVisits).toHaveBeenCalledTimes(deletions)
  expect(document.cookie.toLowerCase()).toBe('consent=no; path=/; max-age=15552000; samesite=lax')
  expect(setChoice).toHaveBeenLastCalledWith('no')
  expect(startVisits).toHaveBeenCalledTimes(deletions)
})

test('a refusal stays effective when the browser keeps the old cookie', () => {
  const stop = vi.fn()
  vi.mocked(startVisits).mockReturnValue(stop)
  vi.stubGlobal(
    'document',
    Object.defineProperty(new EventTarget(), 'cookie', {
      get: () => 'consent=yes',
      set: vi.fn(),
    })
  )
  const refuse = observe().choose.bind(null, 'no')
  vi.advanceTimersByTime(1200)
  refuse?.()
  window.dispatchEvent(new Event('focus'))
  expect(stop).toHaveBeenCalledOnce()
  expect(startVisits).toHaveBeenCalledOnce()
  expect(setChoice).toHaveBeenLastCalledWith('no')
  expect(forgetVisits).toHaveBeenCalledOnce()
})

test('a remote refusal releases the tracker and a new local yes starts it exactly once', () => {
  const stop = vi.fn()
  vi.mocked(startVisits).mockReturnValue(stop)
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie: 'consent=yes' }))
  const accept = observe().choose.bind(null, 'yes')
  vi.advanceTimersByTime(1200)
  expect(startVisits).toHaveBeenCalledOnce()
  document.cookie = 'consent=no'
  window.dispatchEvent(new Event('focus'))
  expect(stop).toHaveBeenCalledOnce()
  expect(setChoice).toHaveBeenLastCalledWith('no')
  expect(forgetVisits).not.toHaveBeenCalled()
  accept?.()
  accept?.()
  expect(startVisits).toHaveBeenCalledTimes(2)
  expect(setChoice).toHaveBeenLastCalledWith('yes')
})

test.each(['yes', 'no'])('the initial read restores only the saved %s without asking again', (choice) => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie: `lang=it;consent=${choice}; theme=dark` }))
  observe()
  vi.advanceTimersByTime(1199)
  expect(setChoice).toHaveBeenCalledExactlyOnceWith(choice)
  expect(startVisits).toHaveBeenCalledTimes(choice === 'yes' ? 1 : 0)
  vi.advanceTimersByTime(1)
  expect(setChoice).toHaveBeenCalledExactlyOnceWith(choice)
  expect(panel.showPopover).not.toHaveBeenCalled()
})

test.each(['', 'consent=yesterday', 'otherconsent=yes', 'consent=nope'])(
  'asks once without a valid answer (%s)',
  (cookie) => {
    vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie }))
    observe()
    vi.advanceTimersByTime(1200)
    expect(setChoice).not.toHaveBeenCalled()
    expect(startVisits).not.toHaveBeenCalled()
    expect(panel.showPopover).toHaveBeenCalledOnce()
  }
)
