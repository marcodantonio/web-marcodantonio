import { expect, test } from 'vitest'
import { dictionary } from '../src/i18n/index.ts'
import { projectTags, skillGroups } from '../src/site.ts'
import { preferredLang } from '../src/lib/locale.ts'

const shape = (value: unknown): unknown =>
  value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]))
    : typeof value

test('both languages have the same texts, and the facts have a text for each entry', () => {
  expect(shape(dictionary.it)).toStrictEqual(shape(dictionary.en))
  expect(projectTags.length).toBe(dictionary.en.projects.items.length)
  skillGroups.forEach(({ category }) => expect(dictionary.it.skills.categories[category]).toBeTruthy())
})

test('the choice of the visitor wins, then the browser, and a crawler stays on the page it asked for', () => {
  expect(preferredLang(undefined, null)).toBe('it')
  expect(preferredLang('it', 'en-US,en;q=0.9')).toBe('it')
  expect(preferredLang('en', 'it-IT')).toBe('en')
  expect(preferredLang('xx', 'fr-FR,fr;q=0.9,en;q=0.8')).toBe('en')
  expect(preferredLang(undefined, 'it-IT,it;q=0.9,en;q=0.8')).toBe('it')
  expect(preferredLang(undefined, 'en-US,en;q=0.9,it;q=0.8')).toBe('en')
  expect(preferredLang(undefined, '*')).toBe('it')
})
