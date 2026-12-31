import { beforeEach, expect, test, vi } from 'vitest'
import { showToast } from '../src/components/ui/toast-host'
import { toastLabels } from '../src/i18n/toast'
import { notify } from '../src/lib/toast-feedback'

vi.mock('../src/components/ui/toast-host', () => ({ showToast: vi.fn() }))

beforeEach(() => {
  vi.clearAllMocks()
})

test.each([
  ['success', 'status'],
  ['info', 'status'],
  ['error', 'alert'],
] as const)('delivers one localized %s notification', (kind, role) => {
  const message = '  È pronto <a> & 完了  '
  const result = notify(kind, message)
  expect(result).toEqual({ kind, message, role })
  expect(showToast).toHaveBeenCalledExactlyOnceWith(result, toastLabels)
})

test('blank updates never create empty notifications', () => {
  notify('info', '')
  notify('error', '  ')
  expect(showToast).not.toHaveBeenCalled()
})
