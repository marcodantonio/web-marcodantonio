import { expect, it, vi } from 'vitest'
import { bindScores } from '../../src/features/explore/scores'

import { getTranslations, loadLanguage } from '../../src/i18n'

await Promise.all([loadLanguage('en'), loadLanguage('it')])

vi.mock('@/features/explore/lib/store', () => ({ load: () => '', save: vi.fn() }))

it('sends one score for two synchronous submissions and unlocks after rejection', async ({ onTestFinished }) => {
  const post = Promise.withResolvers<Response>()
  const send = vi.fn(() => post.promise)
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
    init.method === 'POST' ? send() : Promise.resolve(Response.json({ scores: [] }))
  )
  const host = document.createElement('div')
  const stop = bindScores(host, 'dance', getTranslations('it').explore.scores, 3)

  onTestFinished(() => {
    stop()
    vi.unstubAllGlobals()
  })

  const form = host.querySelector('form')!
  const button = form.querySelector('button')!
  form.querySelector('input')!.value = 'ABC'

  form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
  form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
  expect(send).toHaveBeenCalledOnce()
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  post.reject(new TypeError('offline'))
  await vi.waitFor(() => expect(button.disabled).toBe(false))
  expect(button.disabled).toBe(false)
  expect(button.hasAttribute('aria-busy')).toBe(false)
})
