/** Native Turnstile in explicit mode, shared by the two forms. */
import type { Theme } from './theme'
import { watchTurnstileScript } from './turnstile-script'
import { turnstileSiteKey } from '@/site'

const LOAD_LIMIT = 15_000
const ANSWER_LIMIT = 30_000

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string
      theme: Theme
      execution: 'execute'
      appearance: 'execute'
      retry: 'never'
      'refresh-expired': 'never'
      'refresh-timeout': 'never'
      callback: (token: string) => void
      'error-callback': () => void
      'expired-callback': () => void
      'timeout-callback': () => void
    }
  ) => string | null | undefined
  reset: (id: string) => void
  execute: (id: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let waiting = 0

/** Leave the script in place while another form is still waiting for it. */
function loadScript(ready: () => void, failed: () => void) {
  const request = watchTurnstileScript('cf-turnstile-script', ready, failed, (url) =>
    document.querySelector<HTMLScriptElement>(`script[src="${url}"]`)
  )
  waiting++

  return (discard = false) => {
    waiting--
    request.detach(discard && !waiting && !window.turnstile)
  }
}

/** Each guard owns its widget, deadline and pending submission. */
export function createTurnstile(theme: Theme) {
  let container: HTMLElement | null = null
  let detach: ReturnType<typeof loadScript> | undefined
  let widget: { api: TurnstileApi; id: string } | undefined
  let pending: { executing: boolean; resolve: (token: string) => void; reject: (error: Error) => void } | undefined
  let timer: ReturnType<typeof setTimeout>

  function fail() {
    clearTimeout(timer)
    // On unmount a new theme may immediately subscribe to the same download.
    detach?.(container !== null)
    detach = undefined
    pending?.reject(new Error('Turnstile check failed'))
    pending = undefined
    const previous = widget
    widget = undefined

    if (previous?.id) {
      previous.api.remove(previous.id)
    }
  }

  function render(api: TurnstileApi, element: HTMLElement) {
    // A retired widget can still report an answer after a manual retry.
    const current = { api, id: '' }
    widget = current

    function failed() {
      if (widget === current) {
        fail()
      }
    }

    const id = api.render(element, {
      sitekey: turnstileSiteKey,
      theme,
      execution: 'execute',
      appearance: 'execute',
      retry: 'never',
      'refresh-expired': 'never',
      'refresh-timeout': 'never',
      callback(token) {
        if (widget !== current || !pending?.executing) {
          return
        }

        if (!token.trim()) {
          return fail()
        }

        clearTimeout(timer)
        pending.resolve(token)
        pending = undefined
      },
      'error-callback': failed,
      'expired-callback': failed,
      'timeout-callback': failed,
    })

    if (!id) {
      return fail()
    }

    if (widget !== current) {
      return api.remove(id)
    }

    current.id = id
  }

  function prepare() {
    if (!container) {
      return
    }

    const api = window.turnstile

    if (!api) {
      detach ??= loadScript(prepare, fail)

      return
    }

    detach?.()
    detach = undefined

    try {
      if (!widget) {
        render(api, container)
      }

      if (!widget || !pending) {
        return
      }

      const { id } = widget
      api.reset(id)

      // A synchronous error during reset cancels the submission.
      if (pending) {
        clearTimeout(timer)
        timer = setTimeout(fail, ANSWER_LIMIT)
        pending.executing = true
        api.execute(id)
      }
    } catch {
      fail()
    }
  }

  function mount(element: HTMLElement) {
    container = element
    prepare()

    return () => {
      container = null
      fail()
    }
  }

  function getToken() {
    return new Promise<string>((resolve, reject) => {
      if (pending) {
        return reject(new Error('Turnstile check already in progress'))
      }

      pending = { executing: false, resolve, reject }
      timer = setTimeout(fail, LOAD_LIMIT)
      prepare()
    })
  }

  return { mount, getToken }
}
