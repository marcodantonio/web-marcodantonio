import { expect, it, vi } from 'vitest'
import { turnstileEvents, watchTurnstileScript } from '../../src/lib/turnstile-script'

it('shares a pending script without detaching the other subscriber', () => {
  const element = document.createElement('script')
  element.id = 'pending-widget'
  document.head.append(element)
  const loaded = vi.fn()
  const failed = vi.fn()
  const otherLoaded = vi.fn()
  const otherFailed = vi.fn()
  const first = watchTurnstileScript(element.id, loaded, failed)
  const second = watchTurnstileScript(element.id, otherLoaded, otherFailed)

  try {
    expect(first.created).toBe(false)
    expect(second.script).toBe(element)
    first.detach(false)
    expect(element.isConnected).toBe(true)
    element.dispatchEvent(new Event('load'))
    element.dispatchEvent(new Event('error'))
    expect(loaded).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
    expect(otherLoaded).toHaveBeenCalledOnce()
    expect(otherFailed).toHaveBeenCalledOnce()
    second.detach(true)
    expect(element.isConnected).toBe(false)
    element.dispatchEvent(new Event('load'))
    expect(otherLoaded).toHaveBeenCalledOnce()
  } finally {
    first.detach(false)
    second.detach(true)
  }
})

it('builds a fresh explicit script after an error without contacting a provider', () => {
  // Stage new scripts in an inert fragment, so no remote code is fetched.
  const fragment = document.createDocumentFragment()
  const append = vi.spyOn(document.head, 'appendChild').mockImplementation((element) => fragment.appendChild(element))
  const failed = vi.fn()
  const loaded = vi.fn()

  try {
    const first = watchTurnstileScript('new-widget', loaded, failed)
    expect(first.created).toBe(true)
    expect(first.script).toBeInstanceOf(HTMLScriptElement)
    expect(first.script.getAttribute('src')).toBe(
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    )
    expect(first.script.hasAttribute('async')).toBe(true)
    expect(first.script.hasAttribute('defer')).toBe(true)
    first.script.dispatchEvent(new Event('error'))
    first.detach(true)
    expect(failed).toHaveBeenCalledOnce()
    expect(fragment.childElementCount).toBe(0)
    const retry = watchTurnstileScript('new-widget', loaded, failed)
    expect(retry.script).not.toBe(first.script)
    retry.script.dispatchEvent(new Event('load'))
    retry.detach(true)
    expect(loaded).toHaveBeenCalledOnce()
  } finally {
    append.mockRestore()
  }
})

it('publishes normalized proofs and invalidates each failed or expired challenge', () => {
  const publish = vi.fn()
  const fail = vi.fn()
  const widget = turnstileEvents(publish, fail)
  expect(widget.retry).toBe('never')
  expect(widget['refresh-expired']).toBe('never')
  expect(widget['refresh-timeout']).toBe('never')
  widget.callback('  answer  ')
  widget.callback('  ')
  widget.callback('x'.repeat(2049))
  widget['error-callback']()
  widget['expired-callback']()
  widget['timeout-callback']()
  expect(publish).toHaveBeenCalledExactlyOnceWith('answer')
  expect(fail).toHaveBeenCalledTimes(5)
})
