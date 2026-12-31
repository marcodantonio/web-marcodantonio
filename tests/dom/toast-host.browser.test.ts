import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { notify } from '../../src/lib/toast-feedback'
import { showToast } from '../../src/components/ui/toast-host'
import { feedback } from '../../src/lib/feedback'
import { toastLabels } from '../../src/i18n/toast'

const host = () => document.querySelector<HTMLElement>('[data-part="toast-host"]')
const initialLanguage = document.documentElement.lang

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
})

afterEach(() => {
  host()?.remove()
  document.documentElement.lang = initialLanguage
  vi.useRealTimers()
})

function paint() {
  vi.advanceTimersToNextFrame()
  vi.advanceTimersToNextFrame()
}

it.each(['it', 'en'])('announces localized messages in %s without moving focus', (lang) => {
  document.documentElement.lang = lang
  const labels = toastLabels(lang)
  const focus = document.activeElement
  showToast(feedback('info', '  '), toastLabels)
  expect(host()).toBeNull()
  showToast(feedback('success', 'Saved'), toastLabels)
  const status = host()?.querySelector('[role="status"]')
  expect(status?.textContent).toBe('')
  paint()
  expect(status?.textContent).toBe('Saved')
  expect(status?.getAttribute('aria-live')).toBe('polite')
  expect(host()?.getAttribute('aria-label')).toBe(labels.title)
  expect(document.activeElement).toBe(focus)
  const button = host()?.querySelector('button')
  expect(button?.getAttribute('aria-label')).toBe(labels.dismiss)
  button?.focus()
  vi.advanceTimersByTime(7000)
  expect(host()).not.toBeNull()
  button?.click()
  expect(host()).toBeNull()
})

it('keeps errors visible under the pointer and expires messages independently', () => {
  showToast(feedback('error', 'Failed'), toastLabels)
  showToast(feedback('info', 'Pending'), toastLabels)
  paint()
  const alert = host()?.querySelector('[role="alert"]')
  expect(alert?.textContent).toBe('Failed')
  const item = alert?.closest('[data-part="toast"]')
  item?.dispatchEvent(new PointerEvent('pointerenter'))
  vi.advanceTimersByTime(11000)
  expect(alert?.isConnected).toBe(true)
  expect(host()?.querySelector('[role="status"]')).toBeNull()
  item?.dispatchEvent(new PointerEvent('pointerleave'))
  vi.advanceTimersByTime(10000)
  expect(host()).toBeNull()
})

it('contains notifications within the focused dialog and drops messages dismissed before paint', () => {
  const dialog = document.body.appendChild(document.createElement('dialog'))
  const control = dialog.appendChild(document.createElement('button'))
  dialog.showModal()

  try {
    control.focus()
    notify('success', '  ')
    expect(host()).toBeNull()
    notify('success', 'Saved')
    expect(host()?.parentElement).toBe(dialog)
    const close = host()?.querySelector('button')
    close?.click()
    paint()
    expect(host()).toBeNull()
    expect(document.activeElement).toBe(control)
    notify('error', 'Failed')
    paint()
    const dismiss = host()?.querySelector('button')
    dismiss?.focus()
    vi.advanceTimersByTime(12000)
    expect(host()).not.toBeNull()
    control.focus()
    vi.advanceTimersByTime(10000)
    expect(host()).toBeNull()
  } finally {
    dialog.close()
    dialog.remove()
  }
})

it('preserves other content when the last toast expires in an existing host', () => {
  const region = document.body.appendChild(document.createElement('section'))
  region.dataset['part'] = 'toast-host'
  const note = region.appendChild(document.createElement('p'))
  note.textContent = 'Previous notification'

  showToast(feedback('info', 'Saved'), toastLabels)
  paint()
  expect(region.querySelector('[role="status"]')?.textContent).toBe('Saved')
  vi.advanceTimersByTime(6000)
  expect(host()).toBe(region)
  expect(region.childElementCount).toBe(1)
  expect(region.firstElementChild).toBe(note)
})

it('waits for focus to leave when the dismiss button is focused before announcement', () => {
  showToast(feedback('info', 'Ready'), toastLabels)
  const button = host()?.querySelector('button')
  button?.focus()
  paint()
  expect(document.activeElement).toBe(button)
  vi.advanceTimersByTime(7000)
  expect(host()?.querySelector('[role="status"]')?.textContent).toBe('Ready')
  button?.blur()
  vi.advanceTimersByTime(6000)
  expect(host()).toBeNull()
})

it('does not announce an item removed between animation frames', async () => {
  showToast(feedback('info', 'Obsolete'), toastLabels)
  const item = host()?.querySelector('[data-part="toast"]')
  const status = item?.querySelector('[role="status"]')
  vi.advanceTimersToNextFrame()
  item?.remove()
  vi.advanceTimersToNextFrame()
  expect(status?.textContent).toBe('')
  expect(host()?.childElementCount).toBe(0)
  host()?.remove()
  await Promise.resolve()
  expect(vi.getTimerCount()).toBe(0)
})

it('tracks a moved stack and clears paused notifications when its new parent disappears', async () => {
  const portal = document.body.appendChild(document.createElement('section'))
  const container = portal.appendChild(document.createElement('section'))

  try {
    showToast(feedback('error', 'Failed'), toastLabels)
    const region = host()

    if (!region) {
      throw new Error('Missing notification host')
    }

    region.querySelector('[data-part="toast"]')?.dispatchEvent(new PointerEvent('pointerenter'))
    paint()
    container.appendChild(region)
    await Promise.resolve()

    const sibling = container.appendChild(document.createElement('p'))
    sibling.remove()
    await Promise.resolve()
    expect(region.parentElement).toBe(container)
    vi.advanceTimersByTime(11000)
    expect(region.querySelector('[role="alert"]')?.textContent).toBe('Failed')
    container.remove()
    await Promise.resolve()
    expect(region.childElementCount).toBe(0)
    expect(container.childElementCount).toBe(0)
  } finally {
    portal.remove()
  }
})
