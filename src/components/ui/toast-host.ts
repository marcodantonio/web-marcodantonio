/**
 * FILE: toast-host.ts
 * USAGE: Display localized actions without moving focus.
 * SCOPE: Native live regions and the adopted toast-feedback.css sheet.
 */
import { adoptStyles } from '../../lib/adopted-styles'
import type { Feedback } from '../../lib/feedback'
import styles from '../../styles/toast-feedback.css?inline'

type ToastLabels = { title: string; dismiss: string }

/* Each page or dialog stack owns one reference, regardless of its message count. */
const stacks = new WeakMap<HTMLElement, ReturnType<typeof watchStack>>()

function watchStack(host: HTMLElement) {
  const release = adoptStyles(styles)
  const dismissals = new Set<() => void>()

  /* A portal or an Astro page can disappear while expiry is paused. */
  const observer = new MutationObserver((changes) => {
    if (!host.isConnected) {
      for (const dismiss of dismissals) {
        dismiss()
      }
    } else if (changes.some(({ removedNodes }) => Array.from(removedNodes).some((node) => node.contains(host)))) {
      // The portal moved without disconnecting. Follow its new ancestors.
      observer.disconnect()
      watchParents()
    }
  })

  function watchParents() {
    for (let parent = host.parentNode; parent; parent = parent.parentNode) {
      observer.observe(parent, { childList: true })
    }
  }

  watchParents()

  return {
    host,
    dismissals,
    remove(dismiss: () => void): void {
      if (!dismissals.delete(dismiss) || dismissals.size) {
        return
      }

      observer.disconnect()
      stacks.delete(host)

      if (!host.childElementCount) {
        host.remove()
      }

      release()
    },
  }
}

/** Keep one stack outside app roots, including after an Astro page swap. */
function toastHost(label: string) {
  const root = document.activeElement?.closest('dialog[open]') ?? document.body
  let host = root.querySelector<HTMLElement>(':scope > [data-part="toast-host"]')

  if (!host) {
    host = document.createElement('section')
    host.dataset['part'] = 'toast-host'
    root.appendChild(host)
  }

  host.setAttribute('aria-label', label)

  let stack = stacks.get(host)

  if (!stack) {
    stack = watchStack(host)
    stacks.set(host, stack)
  }

  return stack
}

/* Localized delivery */

/** One live message per update. The dismiss control stays outside the announcement. */
export function showToast({ kind, role, message }: Feedback, labelsFor: (language: string) => ToastLabels) {
  if (!message || typeof document === 'undefined') {
    return
  }

  const lang = document.documentElement.lang
  const labels = labelsFor(lang)
  const stack = toastHost(labels.title)
  const item = document.createElement('div')
  item.dataset['part'] = 'toast'
  item.dataset['kind'] = kind
  item.lang = lang

  const text = document.createElement('p')
  text.setAttribute('role', role)
  text.setAttribute('aria-atomic', 'true')

  if (role === 'status') {
    text.setAttribute('aria-live', 'polite')
  }

  const close = document.createElement('button')
  close.type = 'button'
  close.setAttribute('aria-label', labels.dismiss)
  close.textContent = '×'
  item.appendChild(text)
  item.appendChild(close)
  stack.host.appendChild(item)

  /* Expire each message independently, pausing while it is being read. */
  let timer: number | undefined
  let hovered = false

  function dismiss() {
    item.remove()
    window.clearTimeout(timer)
    cancelAnimationFrame(frame)
    stack.remove(dismiss)
  }

  function schedule() {
    window.clearTimeout(timer)

    if (item.isConnected && !hovered && document.activeElement !== close) {
      timer = window.setTimeout(dismiss, kind === 'error' ? 10000 : 6000)
    }
  }

  stack.dismissals.add(dismiss)
  close.addEventListener('click', dismiss)
  close.addEventListener('focus', () => window.clearTimeout(timer))
  close.addEventListener('blur', schedule)

  item.addEventListener('pointerenter', () => {
    hovered = true
    window.clearTimeout(timer)
  })

  item.addEventListener('pointerleave', () => {
    hovered = false
    schedule()
  })

  /* Register the live region before changing its text. */
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      if (!item.isConnected) {
        return
      }

      text.textContent = message
      schedule()
    })
  })
}
