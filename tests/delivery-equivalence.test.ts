import { expect, test, vi } from 'vitest'
import { bindingLimitResponse } from '../worker/lib/rate-limit-decision'
import { localInbox, prepareMailDelivery } from '../worker/modules/mail-contract'
import { recipient } from './delivery.fixture'

const letter = { from: 'sender@example.test', to: recipient, subject: 'Notice', text: 'Message' }

test.each([
  { status: 429, success: false, retry: '60' },
  { status: 503, success: null, retry: null },
])('quota failure $status stops delivery and exposes only a valid retry hint', async ({ status, success, retry }) => {
  const limit = vi.fn(async () => {
    if (success === null) {
      throw new Error('offline')
    }

    return { success }
  })
  const response = await bindingLimitResponse(
    { limit },
    'mail:account',
    (code) => new Response(null, { status: code, headers: { 'Retry-After': '999' } })
  )
  expect(limit).toHaveBeenCalledExactlyOnceWith({ key: 'mail:account' })
  expect(response?.status).toBe(status)
  expect(response?.headers.get('Retry-After')).toBe(retry)
  expect(response?.headers.get('Cache-Control')).toBe('no-store')
})

test.each([
  { scenario: 'receipt', action: 'complete' },
  { scenario: 'refusal', action: 'retry' },
  { scenario: 'timeout', action: 'reconcile' },
  { scenario: 'blank receipt', action: 'reconcile' },
])('$scenario produces one provider call and the same decision on replay', async ({ scenario, action }) => {
  const send = vi.fn(async () => {
    if (scenario === 'timeout') {
      throw new TypeError('connection closed')
    }

    if (scenario === 'refusal') {
      throw new Error('E_RATE_LIMIT_EXCEEDED')
    }

    return { messageId: scenario === 'receipt' ? 'accepted' : ' ' }
  })
  const deliver = prepareMailDelivery(letter, { inbox: null, binding: { send } })
  const [first, concurrent] = await Promise.all([deliver(), deliver()])
  expect(first.action).toBe(action)
  expect(concurrent).toEqual(first)
  expect(await deliver()).toEqual(first)
  expect(send).toHaveBeenCalledExactlyOnceWith(letter)
})

test.each([{ code: 'E_RATE_LIMIT_EXCEEDED' }, { code: 'E_SENDER_NOT_VERIFIED' }, { code: 'E_INTERNAL_SERVER_ERROR' }])(
  'a receipt with $code and a message ID requires reconciliation',
  async ({ code }) => {
    const send = vi.fn().mockResolvedValue({ messageId: 'possible-delivery', code })
    const attempt = prepareMailDelivery(letter, { inbox: null, binding: { send } })
    const decision = await attempt()
    expect(decision).toEqual({ action: 'reconcile', code: 'MAIL_PROVIDER_RESPONSE_INVALID' })
    expect(await attempt()).toBe(decision)
    expect(send).toHaveBeenCalledOnce()
  }
)

test('only a new attempt after a definite refusal can send again', async () => {
  const code = 'E_RATE_LIMIT_EXCEEDED'
  const send = vi.fn().mockRejectedValueOnce({ code }).mockResolvedValueOnce({ messageId: 'accepted' })
  const prepare = () => prepareMailDelivery(letter, { inbox: null, binding: { send } })
  const first = prepare()
  const refusal = await first()
  expect(refusal).toEqual({ action: 'retry', code })
  expect(await first()).toBe(refusal)
  expect(send).toHaveBeenCalledOnce()
  const next = prepare()
  const accepted = await next()
  expect(accepted).toEqual({ action: 'complete', messageId: 'accepted' })
  expect(await next()).toBe(accepted)
  expect(await first()).toBe(refusal)
  expect(send).toHaveBeenCalledTimes(2)
})

test('a failed local receipt never retries through the provider', async () => {
  const send = vi.fn()
  const capture = vi.fn(async () => Response.json({ status: 'simulated', code: 'E_RATE_LIMIT_EXCEEDED' }))
  vi.stubGlobal('fetch', capture)

  try {
    const inbox = localInbox({ MAIL_INBOX_DEV: '1' }, true)
    const attempt = prepareMailDelivery(letter, { inbox, binding: { send } })
    expect(await attempt()).toEqual({ action: 'reconcile', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' })
    await attempt()
    expect(capture).toHaveBeenCalledOnce()
    expect(send).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})

test('a provider that never confirms delivery cannot block recovery or trigger a second send', async () => {
  vi.useFakeTimers()
  try {
    let finish!: (value: { messageId: string }) => void
    const receipt = new Promise<{ messageId: string }>((resolve) => {
      finish = resolve
    })
    const send = vi.fn(() => receipt)
    const deliver = prepareMailDelivery(letter, { inbox: null, binding: { send } })
    const first = deliver()
    const concurrent = deliver()
    await vi.advanceTimersByTimeAsync(10_000)
    const decision = await first
    expect(decision).toEqual({ action: 'reconcile', code: 'MAIL_PROVIDER_OUTCOME_UNKNOWN' })
    finish({ messageId: 'late' })
    expect(await concurrent).toBe(decision)
    expect(await deliver()).toBe(decision)
    expect(send).toHaveBeenCalledOnce()
  } finally {
    vi.useRealTimers()
  }
})
