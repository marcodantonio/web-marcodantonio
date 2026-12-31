import { locale } from '../src/i18n/locales'
import { expect, test } from 'vitest'
import { en, homeSeo as enSeo } from '../src/i18n/en.ts'
import { getTranslations } from '../src/i18n/index.ts'
import { it, homeSeo as itSeo } from '../src/i18n/it.ts'
import { projectTags, skillGroups } from '../src/site.ts'
import { explorePath, homePath, missingPath, privacyPath } from '../src/lib/locale.ts'
import { getExploreHead, getHomeHead, getMissingHead, getPrivacyHead, headOf } from '../src/lib/seo.ts'
import { socialTags } from '../src/lib/page-head.ts'

const shape = (value: unknown): unknown =>
  value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]))
    : typeof value

test('both languages have the same texts, and the facts have a text for each entry', () => {
  expect(shape(getTranslations('it'))).toStrictEqual(shape(getTranslations('en')))
  expect(projectTags.length).toBe(getTranslations('en').projects.items.length)

  for (const { category } of skillGroups) {
    expect(getTranslations('it').skills.categories[category]).toBeTruthy()
  }
})

test('switching languages reuses independent copies without changing the text used by the animation', () => {
  const first = getTranslations('it')
  const second = getTranslations('en')

  for (const [copy, source] of [
    [first, it],
    [second, en],
  ] as const) {
    expect(copy.projects.items).not.toBe(source.projects.items)
    expect(copy).toStrictEqual(source)
    expect(JSON.stringify(copy)).toBe(JSON.stringify(source))
  }

  expect(getTranslations('it')).toBe(first)
  expect(getTranslations('en')).toBe(second)
})

test.each(['it', 'en'] as const)('the %s page heads and browser titles match the catalog', (lang) => {
  const copy = { it, en }[lang]
  const seo = { it: itSeo, en: enSeo }[lang]
  const home = getHomeHead(lang)

  expect(getTranslations(lang).seo).toStrictEqual(seo)
  expect(getTranslations(lang).seo).not.toBe(seo)
  expect(home.description).toBe(seo.description)
  expect(home.card?.imageText).toBe(seo.imageText)
  expect(home.facts).toMatchObject({
    '@graph': [
      { '@type': 'Person', description: seo.description },
      { '@type': 'WebSite' },
      { '@type': 'ProfilePage', description: seo.description, inLanguage: lang, url: home.canonical },
    ],
  })
  expect(headOf(homePath(lang), lang)).toEqual(home)
  expect(socialTags(home)).toEqual(
    expect.arrayContaining([
      { property: 'og:description', content: seo.description },
      { property: 'og:locale', content: lang === 'it' ? 'it_IT' : 'en_US' },
      { property: 'og:image:alt', content: seo.imageText },
    ])
  )
  expect(socialTags(getExploreHead(lang))).toEqual([])
  expect(getExploreHead(lang).description).toBe(copy.explore.sub)
  expect(headOf(explorePath(lang), lang)?.title).toBe(`${copy.explore.title} - Marco D'Antonio`)
  expect(getPrivacyHead(lang).description).toBe(copy.privacy.sub)
  expect(headOf(privacyPath(lang), lang)?.title).toBe(`${copy.privacy.title} - Marco D'Antonio`)
  expect(getMissingHead(lang)).toEqual({ title: `${copy.missing.title} - Marco D'Antonio` })
  expect(headOf(missingPath(lang), lang)).toEqual(getMissingHead(lang))
  expect(headOf('/unknown', lang)).toBeUndefined()
})

test('the choice of the visitor wins, then the browser, and a crawler stays on the page it asked for', () => {
  expect(locale.preferred({ stored: undefined, accepted: null })).toBe('it')
  expect(locale.preferred({ stored: 'it', accepted: 'en-US,en;q=0.9' })).toBe('it')
  expect(locale.preferred({ stored: 'en', accepted: 'it-IT' })).toBe('en')
  expect(locale.preferred({ stored: 'xx', accepted: 'fr-FR,fr;q=0.9,en;q=0.8' })).toBe('en')
  expect(locale.preferred({ stored: undefined, accepted: 'it-IT,it;q=0.9,en;q=0.8' })).toBe('it')
  expect(locale.preferred({ stored: undefined, accepted: 'en-US,en;q=0.9,it;q=0.8' })).toBe('en')
  expect(locale.preferred({ stored: undefined, accepted: '*' })).toBe('it')
})
