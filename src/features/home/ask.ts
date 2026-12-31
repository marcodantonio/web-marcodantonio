import { decodeHttpError } from '@/lib/http-client'
import { isInputChoice, isInputObject } from '@/lib/input-validation'
import { bindGuard } from '@/components/guard'
import { getTranslations, type Language } from '@/i18n'
import type { ErrorCode } from '@/i18n/resources'
import { pulseStage, stageSignal } from '@/features/stage/lib/signal'

/** Text-only transcript and a fresh Turnstile challenge for every question. */
export function bindAsk(section: HTMLElement, language: () => Language, signal: AbortSignal) {
  const form = section.querySelector('form')!
  const input = form.querySelector('input')!
  const submit = form.querySelector('button')!
  const prompts = section.querySelector('ul')!
  const log = section.querySelector<HTMLElement>('[role="log"]')!
  const tokenFor = bindGuard(form, 'personai', signal)
  let waiting = false
  function refresh() {
    submit.disabled = waiting || !input.value.trim()
  }

  function say(from: string, text: string) {
    const p = document.createElement('p')
    p.dataset.from = from
    p.textContent = text
    log.append(p)

    return p
  }

  async function request(text: string, lang: Language): Promise<{ answer?: string; error?: ErrorCode }> {
    const turnstileToken = await tokenFor().catch(() => null)

    if (!turnstileToken) {
      return { error: 'security' }
    }

    try {
      const response = await fetch('/api/personai', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, lang, turnstileToken }),
      })

      const result: unknown = await response.json()

      if (response.ok && isInputObject(result) && typeof result['answer'] === 'string') {
        return { answer: result['answer'] }
      }

      const code = decodeHttpError(result)?.code

      return {
        error:
          code === 'rate_limited' ? 'limit' : isInputChoice(code, ['security', 'invalid', 'failed']) ? code : 'failed',
      }
    } catch {
      return { error: 'offline' }
    }
  }

  async function send(text: string) {
    if (waiting || !text.trim()) {
      return
    }

    const lang = language()
    waiting = true
    stageSignal.busy = true
    prompts.remove()
    input.value = ''
    refresh()
    log.querySelector('[data-waiting][data-leaving]')?.remove()
    say('visitor', text)
    const dots = say('marco', '')
    dots.dataset.waiting = ''
    dots.setAttribute('aria-hidden', 'true')

    for (let i = 0; i < 3; i++) {
      dots.append(document.createElement('i'))
    }

    log.scrollTo({ top: log.scrollHeight })
    pulseStage()
    const { answer, error } = await request(text, lang)

    if (signal.aborted) {
      return
    }

    say('marco', answer ?? getTranslations(lang).errors[error ?? 'failed'])
    dots.dataset.leaving = ''
    waiting = false
    stageSignal.busy = false
    refresh()
    pulseStage()
    log.scrollTo({ top: log.scrollHeight })
    const fade = dots.getAnimations()[0]
    void (fade?.finished ?? Promise.resolve()).then(
      () => dots.remove(),
      () => dots.remove()
    )
  }

  input.addEventListener('input', refresh, { signal })
  prompts.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest('button')

      if (button) {
        void send(button.textContent ?? '')
      }
    },
    { signal }
  )
  form.addEventListener(
    'submit',
    (event) => {
      event.preventDefault()
      void send(input.value)
    },
    { signal }
  )
  signal.addEventListener(
    'abort',
    () => {
      stageSignal.busy = false
    },
    { once: true }
  )
  refresh()
}
