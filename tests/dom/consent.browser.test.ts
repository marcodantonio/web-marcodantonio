import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CONSENT_COOKIE, readChoice } from '../../src/lib/consent-policy'
import { CONSENT_DELAY_MS, watchVisitConsent } from '../../src/lib/consent-state'

function clearChoice() {
  document.cookie = CONSENT_COOKIE + '=; Path=/; Max-Age=0'
}

beforeEach(clearChoice)
afterEach(clearChoice)

it('starts once for explicit consent and stops before erasing visit data', () => {
  const events: string[] = []
  const changed = vi.fn()
  const controller = watchVisitConsent(
    () => {
      events.push('start')

      return () => events.push('stop')
    },
    async () => {
      events.push('forget')
    },
    changed
  )

  try {
    expect(controller.refresh()).toBeUndefined()
    controller.choose('no')
    expect(events).toEqual([])
    controller.choose('yes')
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(events).toEqual(['start'])
    expect(readChoice(document.cookie)).toBe('yes')
    controller.choose('no')
    controller.choose('no')
    expect(events).toEqual(['start', 'stop', 'forget'])
    expect(readChoice(document.cookie)).toBe('no')
    expect(changed.mock.calls).toEqual([['no'], ['yes'], ['no']])
  } finally {
    controller.dispose()
  }
})

it('observes changes from other tabs only while mounted and handles back navigation', () => {
  const stop = vi.fn()
  const start = vi.fn(() => stop)
  const forget = vi.fn(async () => undefined)
  const changed = vi.fn()
  const controller = watchVisitConsent(start, forget, changed)

  try {
    controller.refresh()
    document.cookie = CONSENT_COOKIE + '=yes; Path=/'
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    expect(start).toHaveBeenCalledOnce()
    clearChoice()
    window.dispatchEvent(new Event('focus'))
    expect(stop).toHaveBeenCalledOnce()
    expect(changed).toHaveBeenLastCalledWith(undefined)
    expect(forget).not.toHaveBeenCalled()
  } finally {
    controller.dispose()
  }

  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  window.dispatchEvent(new Event('focus'))
  expect(start).toHaveBeenCalledOnce()
})

it('honors a refusal from the footer before deferred initialization', () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const forget = vi.fn(async () => undefined)
  const start = vi.fn(() => vi.fn())
  const controller = watchVisitConsent(start, forget, vi.fn())

  try {
    controller.choose('no')
    expect(start).not.toHaveBeenCalled()
    expect(forget).toHaveBeenCalledOnce()
    expect(controller.refresh()).toBe('no')
  } finally {
    controller.dispose()
  }
})

it('rejects ambiguous cookies and respects a refusal even if the browser blocks the write', () => {
  expect(readChoice('consent=yes; consent=yes')).toBeUndefined()
  expect(readChoice('consent=no; consent=yes')).toBeUndefined()
  expect(readChoice('consent=invalid')).toBeUndefined()
  const start = vi.fn(() => vi.fn())
  const forget = vi.fn(async () => undefined)
  const controller = watchVisitConsent(start, forget, vi.fn())
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const setter = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined)

  try {
    expect(controller.refresh()).toBe('yes')
    controller.choose('no')
    expect(controller.refresh()).toBe('no')
    controller.choose('no')
    window.dispatchEvent(new Event('focus'))
    expect(controller.refresh()).toBe('no')
    expect(start).toHaveBeenCalledOnce()
    expect(forget).toHaveBeenCalledOnce()
  } finally {
    setter.mockRestore()
    controller.dispose()
  }
})

it('stops and requests removal even when an explicit refusal cannot write the cookie', () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const stop = vi.fn()
  const start = vi.fn(() => stop)
  const forget = vi.fn(async () => undefined)
  const controller = watchVisitConsent(start, forget, vi.fn())
  const setter = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => {
    throw new DOMException('Denied', 'SecurityError')
  })

  try {
    controller.refresh()
    controller.choose('no')
    expect(stop).toHaveBeenCalledBefore(forget)
    expect(controller.refresh()).toBe('no')
    expect(start).toHaveBeenCalledOnce()
  } finally {
    setter.mockRestore()
    controller.dispose()
  }
})

it('treats inaccessible cookie storage as missing consent and can still revoke a known yes', () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const stop = vi.fn()
  const forget = vi.fn(async () => undefined)
  const controller = watchVisitConsent(() => stop, forget, vi.fn())
  controller.refresh()
  const getter = vi.spyOn(document, 'cookie', 'get').mockImplementation(() => {
    throw new DOMException('Denied', 'SecurityError')
  })

  try {
    controller.choose('no')
    expect(stop).toHaveBeenCalledBefore(forget)
    expect(controller.refresh()).toBeUndefined()
  } finally {
    getter.mockRestore()
    controller.dispose()
  }
})

it('owns one pending prompt, rechecks before showing it and cancels on answer and disposal', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const start = vi.fn(() => vi.fn())
  const show = vi.fn()
  const controller = watchVisitConsent(start, async () => undefined, vi.fn())

  try {
    controller.ask(show)
    controller.ask(show)
    vi.advanceTimersByTime(CONSENT_DELAY_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledOnce()
    controller.ask(show)
    controller.choose('no')
    expect(vi.getTimerCount()).toBe(0)
    controller.ask(show)
    expect(vi.getTimerCount()).toBe(0)
    document.cookie = CONSENT_COOKIE + '=yes; Path=/'
    controller.ask(show, 0)
    expect(start).not.toHaveBeenCalled()
    vi.advanceTimersByTime(0)
    expect(start).toHaveBeenCalledOnce()
    controller.ask(show, CONSENT_DELAY_MS)
    controller.dispose()
    vi.advanceTimersByTime(CONSENT_DELAY_MS)
    expect(start).toHaveBeenCalledOnce()
    expect(show).toHaveBeenCalledOnce()
  } finally {
    controller.dispose()
    vi.useRealTimers()
  }
})

it('remembers a refusal across a temporary loss of storage access', () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const start = vi.fn(() => vi.fn())
  const controller = watchVisitConsent(start, async () => undefined, vi.fn())
  const getter = vi.spyOn(document, 'cookie', 'get').mockReturnValue('')
  const setter = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined)

  try {
    controller.choose('no')
    getter.mockReturnValue('consent=yes')
    expect(controller.refresh()).toBe('no')
    expect(start).not.toHaveBeenCalled()
    controller.choose('yes')
    expect(start).toHaveBeenCalledOnce()
  } finally {
    setter.mockRestore()
    getter.mockRestore()
    controller.dispose()
  }
})

it('can revoke a newly readable yes even after refusing without cookie access', () => {
  const start = vi.fn(() => vi.fn())
  const forget = vi.fn(async () => undefined)
  const controller = watchVisitConsent(start, forget, vi.fn())
  const getter = vi.spyOn(document, 'cookie', 'get').mockReturnValue('')
  const setter = vi.spyOn(document, 'cookie', 'set').mockImplementation(() => undefined)

  try {
    controller.choose('no')
    expect(forget).not.toHaveBeenCalled()
    getter.mockReturnValue('consent=yes')
    expect(controller.refresh()).toBe('no')
    controller.choose('no')
    controller.choose('no')
    expect(forget).toHaveBeenCalledOnce()
    expect(start).not.toHaveBeenCalled()
    controller.choose('yes')
    expect(start).toHaveBeenCalledOnce()
    controller.choose('no')
    expect(forget).toHaveBeenCalledTimes(2)
  } finally {
    setter.mockRestore()
    getter.mockRestore()
    controller.dispose()
  }
})

it('can observe a withdrawal on focus when Cookie Store access is denied', () => {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'cookieStore')
  const stop = vi.fn()
  const controller = watchVisitConsent(
    () => stop,
    async () => undefined,
    vi.fn()
  )
  Object.defineProperty(window, 'cookieStore', {
    configurable: true,
    get() {
      throw new DOMException('Denied', 'SecurityError')
    },
  })

  try {
    document.cookie = CONSENT_COOKIE + '=yes; Path=/'
    controller.refresh()
    clearChoice()
    window.dispatchEvent(new Event('focus'))
    expect(stop).toHaveBeenCalledOnce()
  } finally {
    controller.dispose()

    if (descriptor) {
      Object.defineProperty(window, 'cookieStore', descriptor)
    } else {
      Reflect.deleteProperty(window, 'cookieStore')
    }
  }
})

it('ignores consent callbacks retained by a tracker after the page was disposed', () => {
  const stop = vi.fn()
  const start = vi.fn<(lost: () => void) => () => void>(() => stop)
  const controller = watchVisitConsent(start, async () => undefined, vi.fn())

  try {
    controller.choose('yes')
    const lost = start.mock.calls[0]![0]
    controller.dispose()
    lost()
    window.dispatchEvent(new Event('focus'))
    expect(stop).toHaveBeenCalledOnce()
    expect(start).toHaveBeenCalledOnce()
    expect(controller.refresh()).toBe('yes')
    expect(start).toHaveBeenCalledTimes(2)
    clearChoice()
    lost()
    expect(stop).toHaveBeenCalledOnce()
    controller.refresh()
    expect(stop).toHaveBeenCalledTimes(2)
  } finally {
    controller.dispose()
  }
})

it('rechecks consent when the active tracker reports a lost cookie', () => {
  const stop = vi.fn()
  const start = vi.fn<(lost: () => void) => () => void>(() => stop)
  const changed = vi.fn()
  const forget = vi.fn(async () => undefined)
  const controller = watchVisitConsent(start, forget, changed)

  try {
    controller.choose('yes')
    const lost = start.mock.calls[0]![0]
    clearChoice()
    lost()
    expect(stop).toHaveBeenCalledOnce()
    expect(changed.mock.calls).toEqual([['yes'], [undefined]])
    expect(forget).not.toHaveBeenCalled()
  } finally {
    controller.dispose()
  }
})
