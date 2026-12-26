import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { toast, Toaster } from 'sonner'
import { afterEach, expect, test } from 'vitest'
import { notify } from '../src/lib/toast-feedback'

afterEach(() => {
  toast.dismiss()
})

test('Sonner provides a single live region for announcements', () => {
  const markup = renderToStaticMarkup(createElement(Toaster))
  expect(markup.match(/aria-live="polite"/g)).toHaveLength(1)
})

test.each(['success', 'info', 'error'] as const)('delivers one localized %s notification', (kind) => {
  const message = '\u00c8 pronto <a> & \u5b8c\u4e86'
  notify(kind, message)
  expect(toast.getToasts()).toMatchObject([{ type: kind, title: message }])
})

test('blank updates never create empty notifications', () => {
  notify('info', '')
  notify('error', '  ')
  expect(toast.getToasts()).toHaveLength(0)
})
