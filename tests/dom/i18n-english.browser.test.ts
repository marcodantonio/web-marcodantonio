import { expect, test, vi } from 'vitest'

const italian = vi.hoisted(() => vi.fn())

vi.mock('../../src/i18n/it.ts', () => {
  italian()
  throw new Error('Italian catalog unavailable')
})

test('starts in English and retains the active copy and metadata if Italian cannot load', async () => {
  const previous = document.documentElement.lang
  const island = document.body.appendChild(document.createElement('div'))
  island.dataset.scene = 'home'
  document.documentElement.lang = 'en'

  try {
    await import('../../src/lib/visits')
    const { getTranslations, loadLanguage } = await import('../../src/i18n')
    const { getPrivacyHead } = await import('../../src/lib/seo')
    const copy = getTranslations('en')
    expect(getPrivacyHead('en').description).toBe(copy.privacy.sub)
    expect(italian).not.toHaveBeenCalled()

    await expect(loadLanguage('it')).rejects.toThrow()
    expect(italian).toHaveBeenCalledOnce()
    expect(getTranslations('en')).toBe(copy)
    expect(getPrivacyHead('en').description).toBe(copy.privacy.sub)
  } finally {
    island.remove()
    document.documentElement.lang = previous
  }
})
