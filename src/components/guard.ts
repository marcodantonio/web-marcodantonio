import { createTurnstile, type TurnstileAction } from '@/lib/turnstile'
import { documentTheme } from '@/lib/theme-preference'

/** One lazy widget per form, disposed before another theme or scene takes over. */
export function bindGuard(form: HTMLFormElement, action: TurnstileAction, signal: AbortSignal) {
  const box = document.createElement('div')
  box.id = action === 'contact' ? 'contact-guard' : 'ask-guard'
  box.dataset.part = 'guard'
  let widget: ReturnType<typeof createTurnstile> | undefined
  let release: (() => void) | undefined
  function prepare() {
    if (!widget && !signal.aborted) {
      if (action === 'contact') {
        form.insertBefore(box, form.querySelector('button'))
      } else {
        form.parentNode!.insertBefore(box, form.nextSibling)
      }

      widget = createTurnstile(documentTheme(), action)
      release = widget.mount(box)
    }
  }

  function clear() {
    release?.()
    release = undefined
    widget = undefined
    box.remove()
  }

  signal.addEventListener('abort', clear, { once: true })
  form.addEventListener('focusin', prepare, { signal })
  window.addEventListener(
    'portfolio:theme',
    () => {
      if (widget) {
        clear()
        prepare()
      }
    },
    { signal }
  )

  return async () => {
    prepare()

    return widget?.getToken()
  }
}
