import { afterEach, expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { bindAsk } from '../../src/features/home/ask'
import { PULSE_EVENT, stageSignal } from '../../src/features/stage/lib/signal'
import { getTranslations, loadLanguage, type Language } from '../../src/i18n'

await Promise.all([loadLanguage('en'), loadLanguage('it')])

const chat = vi.hoisted(() => ({ lang: 'en' as Language, getToken: vi.fn<() => Promise<string>>() }))

vi.mock('@/lib/turnstile', () => ({ createTurnstile: () => ({ mount: () => undefined, getToken: chat.getToken }) }))
const request = vi.fn<typeof fetch>()
let dispose: (() => void) | undefined

function openChat(lang: Language) {
  chat.lang = lang
  vi.stubGlobal('fetch', request)
  const target = document.createElement('main')
  document.body.append(target)
  const life = new AbortController()
  const { ask } = getTranslations(lang)
  const transcript = document.createElement('div')
  transcript.setAttribute('role', 'log')
  transcript.setAttribute('aria-live', 'polite')
  const prompts = document.createElement('ul')
  const first = document.createElement('button')
  first.textContent = ask.chips[0]!
  prompts.append(first)
  const form = document.createElement('form')
  const input = document.createElement('input')
  input.setAttribute('aria-label', ask.placeholder)
  const submit = document.createElement('button')
  submit.type = 'submit'
  form.append(input, submit)
  target.append(transcript, prompts, form)
  bindAsk(target, () => lang, life.signal)
  const pulse = vi.fn()
  window.addEventListener(PULSE_EVENT, pulse)
  dispose = () => {
    window.removeEventListener(PULSE_EVENT, pulse)
    life.abort()
    target.remove()
  }

  const [prompt] = ask.chips

  if (!prompt) {
    throw new Error('Missing first chat prompt')
  }

  return {
    pulse,
    log: target.querySelector<HTMLElement>('[role="log"]')!,
    prompt: page.getByRole('button', { name: prompt }),
    question: page.getByRole('textbox', { name: ask.placeholder }),
    submit: target.querySelector<HTMLButtonElement>('button[type="submit"]')!,
  }
}

afterEach(() => {
  dispose?.()
  dispose = undefined
  vi.unstubAllGlobals()
  chat.getToken.mockReset()
  request.mockReset()
})

it('keeps a second draft while the stage waits and renders the answer as text', async () => {
  const reply = Promise.withResolvers<Response>()
  chat.getToken.mockResolvedValueOnce('first')
  request.mockReturnValueOnce(reply.promise)
  const { question, submit, log, prompt, pulse } = openChat('en')
  await prompt.click()
  await vi.waitFor(() => expect(stageSignal.busy).toBe(true))
  expect(request).toHaveBeenCalledOnce()
  expect(request).toHaveBeenCalledWith('/api/personai', {
    method: 'POST',
    signal: expect.any(AbortSignal),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: getTranslations('en').ask.chips[0], lang: 'en', turnstileToken: 'first' }),
  })
  expect(pulse).toHaveBeenCalledOnce()
  expect(log.getAttribute('aria-live')).toBe('polite')
  expect(log.querySelector('[data-waiting]')?.getAttribute('aria-hidden')).toBe('true')
  await question.fill('Next question')
  expect(submit.disabled).toBe(true)
  submit.form!.requestSubmit()
  expect(chat.getToken).toHaveBeenCalledOnce()
  const answer = '<strong>Marco</strong>\nSecond line'
  reply.resolve(Response.json({ answer }))
  await vi.waitFor(() => expect(log.querySelector('[data-waiting]')).toBeNull())
  expect(log.lastElementChild?.textContent).toBe(answer)
  expect(log.querySelector('strong')).toBeNull()
  expect(stageSignal.busy).toBe(false)
  expect(pulse).toHaveBeenCalledTimes(2)
  expect(submit.disabled).toBe(false)
  expect(submit.form?.querySelector('input')?.value).toBe('Next question')
})

it('blocks unverified questions and obtains a fresh token for each retry in Italian', async () => {
  chat.getToken
    .mockRejectedValueOnce(new Error('Unavailable'))
    .mockResolvedValueOnce('retry')
    .mockResolvedValueOnce('next')
  request
    .mockResolvedValueOnce(Response.json({ code: 'rate_limited', message: 'Wait' }, { status: 429 }))
    .mockRejectedValueOnce(new TypeError())
  const { prompt, log, question, submit } = openChat('it')
  const { errors } = getTranslations('it')
  await prompt.click()
  await vi.waitFor(() => expect(log.lastElementChild?.textContent).toBe(errors.security))
  expect(request).not.toHaveBeenCalled()

  for (const [draft, token, message] of [
    ['Competenze?', 'retry', errors.limit],
    ['Progetti?', 'next', errors.offline],
  ] as const) {
    await question.fill(draft)
    submit.click()
    await vi.waitFor(() => expect(log.lastElementChild?.textContent).toBe(message))
    expect(request).toHaveBeenLastCalledWith(
      '/api/personai',
      expect.objectContaining({ body: JSON.stringify({ question: draft, lang: 'it', turnstileToken: token }) })
    )
  }

  expect(request).toHaveBeenCalledTimes(2)
  expect(chat.getToken).toHaveBeenCalledTimes(3)
  expect(log.querySelectorAll('[data-from="visitor"]')).toHaveLength(3)
})

it.each([
  { code: 'rate_limited', message: 'Wait' },
  { code: 'rate_limited', message: 'Wait', requestId: 'sample' },
])('translates structured refusals using the local error code', async (body) => {
  chat.getToken.mockResolvedValueOnce('token')
  request.mockResolvedValueOnce(Response.json(body, { status: 429 }))
  const { prompt, log } = openChat('it')
  await prompt.click()
  await vi.waitFor(() => expect(log.lastElementChild?.textContent).toBe(getTranslations('it').errors.limit))
})
