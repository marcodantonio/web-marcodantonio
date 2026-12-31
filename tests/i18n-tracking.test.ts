import { expect, test } from 'vitest'
import { getTranslations } from '../src/i18n'
import type { Copy } from '../src/i18n/resources'
import { places } from '../src/lib/visit-labels'
import { stableName } from '../src/lib/stable-name'

function buttonLabels(copy: Copy) {
  const { ask, contact, controls, explore } = copy

  return [
    controls.menu,
    controls.close,
    ...Object.values(controls.themes),
    ...copy.projects.items.map(({ short }) => short),
    ...ask.chips,
    ask.send,
    ...copy.taste.tags,
    contact.send,
    contact.sending,
    copy.crash.retry,
    copy.consent.settings,
    explore.map,
    explore.enlarge,
    explore.close,
    explore.help.title,
    ...Object.values(explore.actions),
    explore.missions.title,
    explore.missions.stop,
    explore.photo.title,
    explore.photo.take,
    explore.photo.leave,
    explore.photo.share,
    explore.photo.again,
    explore.sound,
    explore.scores.save,
    explore.scores.again,
    ...Object.values(explore.places).map(({ name }) => name),
  ]
}

test('normalizes the clickable controls and project names in either language without changing unrelated values', () => {
  const english = buttonLabels(getTranslations('en'))
  const italian = buttonLabels(getTranslations('it'))
  expect(italian.map(stableName)).toEqual(english)
  expect(english.map(stableName)).toEqual(english)
  expect(stableName('untranslated')).toBe('untranslated')

  for (const { short } of getTranslations('en').projects.items) {
    expect(places.has(`projects: ${short}`)).toBe(true)
  }
})
