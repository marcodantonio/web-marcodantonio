import { expect, it, vi } from 'vitest'
import { resources } from '../../src/i18n/resources'

it('loads the other language only on demand and keeps the selected copy and document intact', async () => {
  const english = vi.spyOn(resources, 'en')
  const previous = document.documentElement.lang
  const container = document.body.appendChild(document.createElement('div'))
  container.dataset.scene = 'home'
  document.documentElement.lang = 'IT-CH'

  try {
    const { getTranslations, loadLanguage, loadLanguageResources } = await import('../../src/i18n')
    const selected = await loadLanguage('it')
    expect(getTranslations('it')).toBe(selected)
    expect(english).not.toHaveBeenCalled()
    expect(() => getTranslations('en')).toThrow(RangeError)
    english.mockRejectedValueOnce(new Error('offline'))
    const failed = loadLanguage('en')
    expect(loadLanguage('en')).toBe(failed)
    await expect(failed).rejects.toThrow('offline')
    expect(() => getTranslations('en')).toThrow(RangeError)
    expect(getTranslations('it')).toBe(selected)
    const [copy, bundle] = await Promise.all([loadLanguage('en'), loadLanguageResources('en')])
    expect(english).toHaveBeenCalledTimes(2)
    expect(copy).toBe(bundle.translation)
    expect(copy).toBe(getTranslations('en'))
    expect(getTranslations('it')).toBe(selected)
    expect(document.documentElement.lang).toBe('IT-CH')
  } finally {
    english.mockRestore()
    container.remove()
    document.documentElement.lang = previous
  }
})
