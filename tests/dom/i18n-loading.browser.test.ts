import { expect, it, vi } from 'vitest'

const english = vi.hoisted(() => vi.fn())

vi.mock('../../src/i18n/en.ts', async (original) => {
  english()

  return original<typeof import('../../src/i18n/en.ts')>()
})

it('loads the other language only on demand and keeps the selected copy and document intact', async () => {
  const previous = document.documentElement.lang
  const island = document.body.appendChild(document.createElement('astro-island'))
  document.documentElement.lang = 'it'

  try {
    const { getTranslations, loadLanguage, loadLanguageResources } = await import('../../src/i18n')
    const selected = await loadLanguage('it')
    expect(getTranslations('it')).toBe(selected)
    expect(english).not.toHaveBeenCalled()
    expect(() => getTranslations('en')).toThrow(RangeError)
    const [copy, bundle] = await Promise.all([loadLanguage('en'), loadLanguageResources('en')])
    expect(english).toHaveBeenCalledOnce()
    expect(copy).toBe(bundle.translation)
    expect(copy).toBe(getTranslations('en'))
    expect(getTranslations('it')).toBe(selected)
    expect(document.documentElement.lang).toBe('it')
  } finally {
    island.remove()
    document.documentElement.lang = previous
  }
})
