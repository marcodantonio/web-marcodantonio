import { exclusiveAction } from '@/lib/resources/exclusive-action'
import { requestWithTimeout } from '@/lib/http-client'
import { pendingButtons } from '@/components/ui/native-button'
import type { Copy } from '@/i18n/resources'
import { type Game, type Score, timeOf } from './lib/scores'
import { load, save } from './lib/store'

/** One request per submission. Closing a card cancels reads, never retries a write. */
export function bindScores(section: HTMLElement, game: Game, text: Copy['explore']['scores'], value?: number) {
  const run = exclusiveAction()
  const status = document.createElement('p')
  status.role = 'status'
  const heading = document.createElement('h3')
  heading.textContent = text[game]
  section.dataset.part = 'scores'
  section.setAttribute('aria-label', text[game])
  const list = document.createElement('ol')
  const notice = document.createElement('p')
  let request: AbortController | undefined
  let closed = false
  async function refresh() {
    request?.abort()
    const controller = new AbortController()
    request = controller
    try {
      const response = await requestWithTimeout({ signal: controller.signal }, (signal) =>
        fetch('/api/scores?game=' + game, { signal })
      )

      if (!response.ok) {
        throw new Error('Scores unavailable')
      }

      const { scores } = (await response.json()) as { scores: Score[] }

      if (controller.signal.aborted) {
        return
      }

      list.replaceChildren(
        ...scores.map((score) => {
          const item = document.createElement('li')
          const name = document.createElement('strong')
          name.textContent = score.name
          const result = document.createElement('span')
          result.textContent = game === 'race' ? timeOf(score.value) : score.value + ' ' + text.rounds
          item.append(name, result)

          return item
        })
      )
      notice.textContent = scores.length ? '' : text.empty
    } catch {
      if (controller.signal.aborted) {
        return
      }

      notice.textContent = text.off
      list.replaceChildren()
    }

    notice.hidden = !notice.textContent
    list.hidden = !list.childElementCount
  }

  if (value !== undefined) {
    const form = document.createElement('form')
    const label = document.createElement('label')
    label.htmlFor = 'score-name'
    label.textContent = text.name
    const input = document.createElement('input')
    input.id = 'score-name'
    input.name = 'name'
    input.required = true
    input.minLength = input.maxLength = 3
    input.pattern = '[A-Za-z0-9]{3}'
    input.autocomplete = 'off'
    input.autocapitalize = 'characters'
    input.spellcheck = false
    input.value = load('name', '')
    const button = document.createElement('button')
    button.type = 'submit'
    button.dataset.part = 'action'
    button.dataset.nativeButton = ''
    button.textContent = text.save
    form.append(label, input, button)
    section.append(form)
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      void run(async () => {
        const name = input.value.toUpperCase()
        save('name', name)
        const restore = pendingButtons([button])
        status.textContent = ''
        const method = 'POST'
        const answer = await requestWithTimeout({ method }, (signal) =>
          fetch('/api/scores', { method: 'POST', body: JSON.stringify({ game, name, value }), signal })
        ).catch(() => null)
        restore()

        if (closed) {
          return
        }

        status.textContent = answer?.ok ? text.saved : text.refused

        if (answer?.ok) {
          form.remove()
          void refresh()
        }
      })
    })
  }

  notice.hidden = list.hidden = true
  section.append(status, heading, notice, list)
  void refresh()

  return () => {
    closed = true
    request?.abort()
  }
}
