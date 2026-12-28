import { Children, isValidElement, type ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import Consent, { ConsentPanel } from '../src/components/consent'
import { dictionary } from '../src/i18n'
import { forgetVisits, startTracking } from '../src/lib/track'

vi.mock('../src/lib/track', () => ({ forgetVisits: vi.fn(), startTracking: vi.fn() }))
vi.mock('../src/contexts/language-context', () => ({ useLanguage: () => ({ lang: 'it', t: dictionary.it }) }))

// Keep the first render's handlers, before the delayed cookie read has updated React state.
const setChoice = vi.fn()
const panel = { showPopover: vi.fn(), hidePopover: vi.fn() }
let initialChoice: 'yes' | undefined

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useEffect: (setup: () => void) => setup(),
  useMemo: (create: () => unknown) => create(),
  useRef: () => ({ current: panel }),
  useState: () => [initialChoice, setChoice],
}))

beforeEach(() => {
  initialChoice = undefined
  vi.useFakeTimers()
  vi.stubGlobal('window', new EventTarget())
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

/** Find the rendered action by its localized text, independently of the layout. */
function findAction(node: ReactNode, label: string): (() => void) | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children: ReactNode; onClick?: () => void }>(child)) {
      continue
    }

    if (child.type === 'button' && child.props.children === label) {
      return child.props.onClick
    }

    const action = findAction(child.props.children, label)

    if (action) {
      return action
    }
  }

  return undefined
}

test.each([
  ['lang=it; consent=yes; theme=dark', 1],
  ['consent=no', 0],
  ['consent=yesterday', 0],
  ['', 0],
] as const)('refusal before the delayed read revokes only an existing yes (%s)', (cookie, deletions) => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie }))
  const refuse = findAction(ConsentPanel(Consent().props), dictionary.it.consent.no)
  expect(refuse).toBeDefined()
  vi.advanceTimersByTime(1199)
  refuse?.()
  expect(forgetVisits).toHaveBeenCalledTimes(deletions)
  expect(document.cookie.toLowerCase()).toBe('consent=no; path=/; max-age=15552000; samesite=lax')
  expect(setChoice).toHaveBeenCalledExactlyOnceWith('no')
  expect(panel.hidePopover).toHaveBeenCalledOnce()
  expect(startTracking).not.toHaveBeenCalled()
})

test('a refusal stays effective when the browser keeps the old cookie', () => {
  const stop = vi.fn()
  vi.mocked(startTracking).mockReturnValue(stop)
  vi.stubGlobal(
    'document',
    Object.defineProperty(new EventTarget(), 'cookie', {
      get: () => 'consent=yes',
      set: vi.fn(),
    })
  )
  const refuse = findAction(ConsentPanel(Consent().props), dictionary.it.consent.no)
  vi.advanceTimersByTime(1200)
  refuse?.()
  window.dispatchEvent(new Event('focus'))
  expect(stop).toHaveBeenCalledOnce()
  expect(startTracking).toHaveBeenCalledOnce()
  expect(setChoice).toHaveBeenLastCalledWith('no')
  expect(forgetVisits).toHaveBeenCalledOnce()
})

test('a remote refusal releases the tracker and a new local yes starts it exactly once', () => {
  initialChoice = 'yes'
  const stop = vi.fn()
  vi.mocked(startTracking).mockReturnValue(stop)
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie: 'consent=yes' }))
  const accept = findAction(ConsentPanel(Consent().props), dictionary.it.consent.yes)
  vi.advanceTimersByTime(1200)
  expect(startTracking).toHaveBeenCalledOnce()
  document.cookie = 'consent=no'
  window.dispatchEvent(new Event('focus'))
  expect(stop).toHaveBeenCalledOnce()
  expect(setChoice).toHaveBeenLastCalledWith('no')
  expect(forgetVisits).not.toHaveBeenCalled()
  accept?.()
  accept?.()
  expect(startTracking).toHaveBeenCalledTimes(2)
  expect(setChoice).toHaveBeenLastCalledWith('yes')
})

test.each(['yes', 'no'])('the delayed read restores only the saved %s without asking again', (choice) => {
  vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie: `lang=it;consent=${choice}; theme=dark` }))
  Consent()
  vi.advanceTimersByTime(1199)
  expect(setChoice).not.toHaveBeenCalled()
  expect(startTracking).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(setChoice).toHaveBeenCalledExactlyOnceWith(choice)
  expect(panel.showPopover).not.toHaveBeenCalled()
})

test.each(['', 'consent=yesterday', 'otherconsent=yes', 'consent=nope'])(
  'asks once without a valid answer (%s)',
  (cookie) => {
    vi.stubGlobal('document', Object.assign(new EventTarget(), { cookie }))
    Consent()
    vi.advanceTimersByTime(1200)
    expect(setChoice).not.toHaveBeenCalled()
    expect(startTracking).not.toHaveBeenCalled()
    expect(panel.showPopover).toHaveBeenCalledOnce()
  }
)
