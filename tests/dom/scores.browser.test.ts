import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import Scores from '../../src/features/explore/scores'

vi.mock('@/contexts/language-context', () => ({
  useLanguage: () => ({ t: { explore: { scores: { name: 'Name', save: 'Save', dance: 'Dance' } } } }),
}))
vi.mock('@/features/explore/lib/store', () => ({ load: () => '', save: vi.fn() }))

it('sends one score for two synchronous submissions and unlocks after rejection', async ({ onTestFinished }) => {
  const post = Promise.withResolvers<Response>()
  const send = vi.fn(() => post.promise)
  vi.stubGlobal('fetch', (_url: string, init: RequestInit) =>
    init.method === 'POST' ? send() : Promise.resolve(Response.json({ scores: [] }))
  )
  const host = document.createElement('div')
  const root = createRoot(host)

  onTestFinished(() => {
    act(() => root.unmount())
    vi.unstubAllGlobals()
  })

  await act(async () => root.render(createElement(Scores, { game: 'dance', value: 3 })))
  const form = host.querySelector('form')!
  const button = form.querySelector('button')!
  form.querySelector('input')!.value = 'ABC'

  act(() => {
    form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
    form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
  })

  expect(send).toHaveBeenCalledOnce()
  expect(button.disabled).toBe(true)
  expect(button.getAttribute('aria-busy')).toBe('true')
  await act(async () => post.reject(new TypeError('offline')))
  expect(button.disabled).toBe(false)
  expect(button.hasAttribute('aria-busy')).toBe(false)
})
