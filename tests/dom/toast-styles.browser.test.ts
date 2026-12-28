/**
 * Check stylesheet ownership across page and dialog notifications.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { adoptStyles } from '../../src/lib/adopted-styles'
import { notify } from '../../src/lib/toast-feedback'
import styles from '../../src/styles/toast-feedback.css?inline'

const host = '[data-part="toast-host"]'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
})

afterEach(() => {
  document.body.querySelector(`:scope > ${host}`)?.remove()
  vi.useRealTimers()
})

function paint() {
  vi.advanceTimersToNextFrame()
  vi.advanceTimersToNextFrame()
}

/* Concurrent hosts and an independent stylesheet owner */
it('shares the adopted sheet through the last page or dialog notification', async () => {
  const initial = [...document.adoptedStyleSheets]
  const release = adoptStyles(styles)
  const sheet = document.adoptedStyleSheets.at(-1)
  const dialog = document.body.appendChild(document.createElement('dialog'))
  const control = dialog.appendChild(document.createElement('button'))

  try {
    notify('success', 'Saved')
    notify('info', 'Pending')
    const page = document.body.querySelector(`:scope > ${host}`)
    page?.querySelector('button')?.click()
    expect(page?.childElementCount).toBe(1)
    dialog.showModal()
    control.focus()
    notify('error', 'Failed')
    paint()
    dialog.querySelector<HTMLButtonElement>(`${host} button`)?.focus()
    expect(document.adoptedStyleSheets).toHaveLength(initial.length + 1)
    release()

    dialog.remove()
    await Promise.resolve()
    expect(dialog.querySelector(host)).toBeNull()
    expect(document.adoptedStyleSheets.at(-1)).toBe(sheet)
    vi.advanceTimersByTime(6000)
    expect(page?.isConnected).toBe(false)
    expect([...document.adoptedStyleSheets]).toEqual(initial)
  } finally {
    release()
    dialog.remove()
  }
})

/* Detached dialogs cannot depend on a future frame or timeout to release styles. */
it.each(['before paint', 'during expiry', 'while paused'])('cleans up a dialog removed %s', async (phase) => {
  const initial = [...document.adoptedStyleSheets]
  const wrapper = document.body.appendChild(document.createElement('section'))
  const dialog = wrapper.appendChild(document.createElement('dialog'))
  const control = dialog.appendChild(document.createElement('button'))

  try {
    dialog.showModal()
    control.focus()
    notify('error', 'Failed')
    expect(dialog.querySelector(host)).not.toBeNull()
    expect(document.adoptedStyleSheets).toHaveLength(initial.length + 1)

    if (phase !== 'before paint') {
      paint()
    }

    if (phase === 'while paused') {
      dialog.querySelector('[data-part="toast"]')?.dispatchEvent(new PointerEvent('pointerenter'))
      // Moving the portal must not drop its toast or lose track of its new parent.
      const nested = wrapper.appendChild(document.createElement('section'))
      nested.append(dialog)
      await Promise.resolve()
      expect(dialog.querySelector(host)).not.toBeNull()
      dialog.remove()
    } else {
      wrapper.remove()
    }

    await Promise.resolve()
    expect(dialog.querySelector(host)).toBeNull()
    expect([...document.adoptedStyleSheets]).toEqual(initial)
  } finally {
    dialog.remove()
    wrapper.remove()
  }
})
