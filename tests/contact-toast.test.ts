import { afterEach, describe, expect, test, vi } from 'vitest'
import { notify } from '../src/lib/toast-feedback'
import { showContactResult } from '../src/features/home/contact.ts'
import { spellWord } from '../src/features/stage/lib/signal.ts'
import { getTranslations } from '../src/i18n/index.ts'
import type { ErrorCode } from '../src/i18n/resources.ts'

vi.mock('../src/lib/toast-feedback', () => ({ notify: vi.fn() }))
vi.mock('../src/features/stage/lib/signal.ts', () => ({ spellWord: vi.fn() }))

afterEach(() => {
  vi.clearAllMocks()
})

describe.each(['it', 'en'] as const)('contact feedback in %s', (lang) => {
  const t = getTranslations(lang)
  const failures: ErrorCode[] = ['security', 'invalid', 'limit', 'failed', 'offline', 'uncertain']

  test('delivery confirms the submission and clears the form', () => {
    const form = { reset: vi.fn() }

    showContactResult(t, undefined, form)

    expect(notify).toHaveBeenCalledExactlyOnceWith('success', t.contact.sent)
    expect(spellWord).toHaveBeenCalledExactlyOnceWith(t.stage.thanks)
    expect(form.reset).toHaveBeenCalledOnce()
  })

  test.each(failures)('%s keeps the message and shows only the localized error', (error) => {
    const form = { reset: vi.fn() }

    showContactResult(t, error, form)

    expect(notify).toHaveBeenCalledExactlyOnceWith('error', t.errors[error])
    expect(spellWord).not.toHaveBeenCalled()
    expect(form.reset).not.toHaveBeenCalled()
  })
})
