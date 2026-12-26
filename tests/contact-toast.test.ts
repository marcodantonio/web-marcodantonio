import { afterEach, describe, expect, test, vi } from 'vitest'
import { toast } from 'sonner'
import { showContactResult } from '../src/features/home/contact.tsx'
import { spellWord } from '../src/features/stage/lib/signal.ts'
import { dictionary, type ErrorCode } from '../src/i18n/index.ts'

vi.mock('../src/features/stage/lib/signal.ts', () => ({ spellWord: vi.fn() }))

afterEach(() => {
  toast.dismiss()
  vi.clearAllMocks()
})

describe.each(['it', 'en'] as const)('contact feedback in %s', (lang) => {
  const t = dictionary[lang]
  const failures: ErrorCode[] = ['security', 'invalid', 'limit', 'failed', 'offline']

  test('delivery confirms the submission and clears the form', () => {
    const form = { reset: vi.fn() }

    showContactResult(t, undefined, form)

    expect(toast.getToasts()).toMatchObject([{ type: 'success', title: t.contact.sent }])
    expect(spellWord).toHaveBeenCalledExactlyOnceWith(t.stage.thanks)
    expect(form.reset).toHaveBeenCalledOnce()
  })

  test.each(failures)('%s keeps the message and shows only the localized error', (error) => {
    const form = { reset: vi.fn() }

    showContactResult(t, error, form)

    expect(toast.getToasts()).toMatchObject([{ type: 'error', title: t.errors[error] }])
    expect(spellWord).not.toHaveBeenCalled()
    expect(form.reset).not.toHaveBeenCalled()
  })
})
