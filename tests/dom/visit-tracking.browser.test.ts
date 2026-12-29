import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { watchVisitConsent } from '../../src/lib/consent-state'
import { CONSENT_COOKIE } from '../../src/lib/consent-policy'
import { startSiteVisits, forgetSiteVisits } from '../../src/lib/visit-tracking'

function visits() {
  const request = vi.fn<Parameters<typeof forgetSiteVisits>[0]>(async () => new Response(null, { status: 204 }))
  const lost = vi.fn()
  const stop = startSiteVisits({
    page: () => 'home',
    placeNow: () => 'gallery',
    languageKey: 'language',
    language: () => 'it',
    theme: () => 'dark',
    nameOf: (target) => (target.closest('button') ? 'details' : null),
    request,
    onConsentLost: lost,
  })

  return { request, lost, stop }
}

function clearChoice() {
  document.cookie = CONSENT_COOKIE + '=; Path=/; Max-Age=0'
}

beforeEach(clearChoice)
afterEach(clearChoice)

it('ignores a page opened without permission even after a later cookie write', async () => {
  const { request, stop } = visits()
  const button = document.createElement('button')
  document.body.append(button)

  try {
    document.cookie = CONSENT_COOKIE + '=yes; Path=/'
    button.click()
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    // Wait behind any POST queued by the opening or the final flush.
    await navigator.locks.request('visit-cookies', () => undefined)
    expect(request).not.toHaveBeenCalled()
  } finally {
    stop()
    button.remove()
  }
})

it('records a public label in capture phase, even when the click removes the control', async () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const { request, stop } = visits()
  const button = document.createElement('button')
  const icon = document.createElement('span')
  icon.textContent = 'private text'
  button.append(icon)
  document.body.append(button)
  button.addEventListener('click', (event) => {
    event.stopPropagation()
    button.remove()
  })

  try {
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce())
    icon.click()
    expect(button.isConnected).toBe(false)
    window.dispatchEvent(new PageTransitionEvent('pagehide'))
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    const [url, options] = request.mock.calls[1]!
    expect(url).toBe('/api/visits')
    expect(options).toMatchObject({
      method: 'POST',
      keepalive: true,
      referrerPolicy: 'origin',
      credentials: 'same-origin',
      mode: 'same-origin',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
    })
    expect(JSON.parse(String(options.body))).toMatchObject({
      page: 'home',
      language: 'it',
      theme: 'dark',
      events: expect.arrayContaining([{ kind: 'click', name: 'details', place: 'gallery' }]),
    })
    expect(options.body).not.toContain('private text')
  } finally {
    stop()
    button.remove()
  }
})

it('discards queued clicks when consent disappears and sends only the deletion request', async () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  const { request, lost, stop } = visits()
  const button = document.createElement('button')
  document.body.append(button)

  try {
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce())
    button.click()
    clearChoice()
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }))
    expect(lost).toHaveBeenCalledOnce()
    await forgetSiteVisits(request)
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenLastCalledWith('/api/visits', {
      method: 'DELETE',
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      keepalive: true,
      referrerPolicy: 'origin',
    })
  } finally {
    stop()
    button.remove()
  }
})

it('restores a pending deletion when the next page loads without consent', async () => {
  document.cookie = CONSENT_COOKIE + '=no; Path=/'
  const request = vi.fn(async () => new Response(null, { status: 204 }))
  request.mockResolvedValueOnce(new Response(null, { status: 503 }))
  await forgetSiteVisits(request)
  const start = vi.fn(() => () => undefined)
  const observer = watchVisitConsent(start, () => forgetSiteVisits(request), vi.fn())

  try {
    expect(localStorage.getItem('visit-removal-pending')).toBe('1')
    observer.refresh()
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(localStorage.getItem('visit-removal-pending')).toBeNull())
    expect(start).not.toHaveBeenCalled()
  } finally {
    observer.dispose()
    localStorage.removeItem('visit-removal-pending')
  }
})

it('preserves elapsed seconds when clicks fill the first batch', async () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  vi.useFakeTimers()
  const button = document.createElement('button')
  document.body.append(button)
  const { request, stop } = visits()

  try {
    for (let i = 0; i < 50; i++) {
      button.click()
    }

    await vi.advanceTimersByTimeAsync(15000)
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3))
    expect(request.mock.calls[2]?.[1].body).toContain('"kind":"view"')
    expect(request.mock.calls[2]?.[1].body).toContain('"seconds":15')
  } finally {
    stop()
    button.remove()
    vi.useRealTimers()
  }
})

it('clears a pending deletion before opening a newly authorized page', async () => {
  document.cookie = CONSENT_COOKIE + '=yes; Path=/'
  localStorage.setItem('visit-removal-pending', '1')
  const { request, stop } = visits()

  try {
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    expect(request.mock.calls.map(([, options]) => options.method)).toEqual(['DELETE', 'POST'])
    expect(localStorage.getItem('visit-removal-pending')).toBeNull()
  } finally {
    stop()
    localStorage.removeItem('visit-removal-pending')
  }
})

it('keeps consent off when storage cannot be read', () => {
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('Storage blocked', 'SecurityError')
  })
  const start = vi.fn(() => () => undefined)
  const forget = vi.fn(async () => undefined)
  const observer = watchVisitConsent(start, forget, vi.fn())

  try {
    expect(observer.refresh()).toBeUndefined()
    expect(read).toHaveBeenCalledWith('visit-removal-pending')
    expect(start).not.toHaveBeenCalled()
    expect(forget).not.toHaveBeenCalled()
  } finally {
    observer.dispose()
    read.mockRestore()
  }
})
