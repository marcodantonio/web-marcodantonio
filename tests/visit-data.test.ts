import { expect, test } from 'vitest'
import {
  countryOf,
  deviceOf,
  maxVisitSeconds,
  maxVisitText,
  parseVisitData,
  visitEventsForSend,
} from '../src/lib/visit-data'
import { visitRows } from '../worker/modules/visit-context'
import { visitSource } from '../worker/modules/visit-source'

const rules = { languages: ['it', 'en'], languageKey: 'language' } as const
const open = { kind: 'open', name: 'home' } as const
const batch = { page: 'home', language: 'it', theme: 'dark', events: [open] }

test('checks language, theme and every event kind before projecting public fields', () => {
  for (const invalid of [
    { language: 'IT' },
    { language: ['it'] },
    { theme: 'system' },
    { theme: null },
    { events: [open, { ...open, kind: 'constructor' }] },
    { events: [open, { ...open, place: null }] },
    { events: [open, { ...open, seconds: null }] },
  ]) {
    expect(parseVisitData({ ...batch, ...invalid }, rules)).toBeUndefined()
  }

  expect(parseVisitData({ ...batch, events: [{ ...open, extra: true }] }, rules)).toStrictEqual({
    ...batch,
    source: '',
    events: [{ ...open, place: '', seconds: 0 }],
  })
})

test('normalizes either language key without bypassing validation of the configured field', () => {
  const legacy = { page: 'home', lang: 'en', theme: 'dark', events: [open] }
  const portfolio = { ...rules, languageKey: 'lang' } as const
  expect(parseVisitData(legacy, rules)).toStrictEqual(parseVisitData({ ...batch, language: 'en' }, rules))
  expect(parseVisitData(batch, portfolio)).toStrictEqual(parseVisitData(batch, rules))
  expect(parseVisitData({ ...batch, lang: 'en' }, rules)?.language).toBe('it')
  expect(parseVisitData({ ...legacy, language: null }, rules)).toBeUndefined()
  expect(parseVisitData({ ...batch, lang: '' }, portfolio)).toBeUndefined()
  expect(parseVisitData({ ...legacy, lang: 'fr' }, rules)).toBeUndefined()
  expect(parseVisitData({ ...batch, language: 'fr' }, portfolio)).toBeUndefined()
})

test('applies the selected language key, theme policy and site place limit', () => {
  const portfolio = { ...rules, languageKey: 'lang', defaultLight: true, maxPlace: 80 } as const
  const click = { kind: 'click', name: 'link', place: 'a'.repeat(80) }
  const input = { ...batch, lang: 'en', theme: 'system', events: [click] }

  expect(parseVisitData({ ...batch, language: undefined }, portfolio)).toBeUndefined()
  expect(parseVisitData(input, portfolio)).toMatchObject({ language: 'en', theme: 'light' })
  expect(parseVisitData({ ...input, theme: 'dark' }, portfolio)?.theme).toBe('dark')
  expect(parseVisitData({ ...input, events: [{ ...click, place: click.place + 'a' }] }, portfolio)).toBeUndefined()
})

test('uses the click origin for page matching and keeps the optional navigation click bounded', () => {
  const events = visitEventsForSend([open], batch.page, 'previous')
  const click = { kind: 'click', name: 'home', place: 'previous' }
  expect(events).toStrictEqual([open, click])
  expect(visitEventsForSend([open], batch.page, 'a'.repeat(maxVisitText + 1))).toStrictEqual([open])

  const match = { ...rules, matchPage: true }
  expect(parseVisitData({ ...batch, events }, match)).toBeUndefined()
  const outgoing = { ...click, name: 'next', place: 'home' }
  expect(parseVisitData({ ...batch, events: [open, outgoing] }, match)?.events[1]).toMatchObject(outgoing)
})

test('checks the same raw duration on send and receive before rounding for storage', () => {
  const view = { kind: 'view', name: 'home', seconds: maxVisitSeconds - 0.25 } as const
  const events = visitEventsForSend([view], batch.page)
  expect(events).toStrictEqual([view])
  expect(parseVisitData({ ...batch, events }, rules)?.events[0]?.seconds).toBe(maxVisitSeconds)

  const invalid = [open, { ...view, seconds: maxVisitSeconds + 0.25 }]
  expect(visitEventsForSend(invalid, batch.page)).toBeUndefined()
  expect(parseVisitData({ ...batch, events: invalid }, rules)).toBeUndefined()
})

test('rejects malformed or oversized input before the site can normalize it', () => {
  const long = 'a'.repeat(maxVisitText + 1)
  const normalize = { ...rules, page: () => 'home', open: () => 'home' }

  for (const input of [
    null,
    [],
    { ...batch, page: long },
    { ...batch, source: long },
    { ...batch, events: [open, null] },
    { ...batch, events: [{ ...open, name: long }] },
    { ...batch, events: [{ ...open, name: '' }] },
    { ...batch, events: [{ ...open, place: long }] },
  ]) {
    expect(parseVisitData(input, normalize)).toBeUndefined()
  }

  expect(visitEventsForSend([open], long)).toBeUndefined()
})

test('projects labels using the normalized page and matches views against that page', () => {
  const view = { kind: 'view', name: 'home', seconds: 1.5 }
  const input = { ...batch, page: '/it/', events: [open, view, { kind: 'click', name: 'next', place: 'home' }] }
  const result = parseVisitData(input, {
    ...rules,
    matchPage: true,
    page: (page) => (page === '/it/' ? 'home' : 'other'),
    open: (_name, page) => page,
    view: (name) => name,
    click: (name, page) => page + '/' + name,
    place: (place) => place && 'section',
  })

  expect(result?.events).toStrictEqual([
    { ...open, place: '', seconds: 0 },
    { ...view, place: '', seconds: 2 },
    { kind: 'click', name: 'home/next', place: 'section', seconds: 0 },
  ])
  const unrelated = { ...batch, events: [open, { ...view, name: 'other' }] }
  expect(parseVisitData(unrelated, { ...rules, matchPage: true })).toBeUndefined()
})

test('keeps only coarse country and device labels', () => {
  expect(['', 'IT', 'T1', 'it', 'ITA'].map(countryOf)).toEqual(['', 'IT', 'T1', 'other', 'other'])
  expect([null, 'Desktop', 'iPad', 'Android', 'Android Mobile', 'iPhone'].map(deviceOf)).toEqual([
    'desktop',
    'desktop',
    'tablet',
    'tablet',
    'phone',
    'phone',
  ])
})

test.each([
  ['  ', ''],
  [' GITHUB.COM ', 'github.com'],
  ['social/post', 'social/post'],
  ['NEWSLETTER-2026', 'newsletter-2026'],
  ['app_2000', 'app_2000'],
  ['app-1999', 'other'],
  ['github.com/path', 'other'],
  ['app-2026?private', 'other'],
  ['unlisted', 'other'],
])('filters attribution %j identically at the source and on receipt', (source, expected) => {
  expect(visitSource(source)).toBe(expected)
  expect(parseVisitData({ ...batch, source }, rules)?.source).toBe(expected)
})

test('projects only the metadata of each event kind onto the wire', () => {
  const events = [
    { ...open, text: 'private', place: 'unused', seconds: 9 },
    { kind: 'view', name: 'home', seconds: 3, url: 'private', place: 'unused' },
    { kind: 'click', name: 'gallery', place: 'home', seconds: 7, input: 'private' },
  ] as const
  expect(visitEventsForSend(events, 'home')).toStrictEqual([
    open,
    { kind: 'view', name: 'home', seconds: 3 },
    { kind: 'click', name: 'gallery', place: 'home' },
  ])
  expect(visitEventsForSend([open], 'home', 'previous')).toStrictEqual([
    open,
    { kind: 'click', name: 'home', place: 'previous' },
  ])
})

test('projects either input language into the same bounded D1 rows for one visit', () => {
  const event = { kind: 'view', name: 'home', seconds: 2.6, text: 'private' }
  const events = [{ ...open, seconds: 9 }, event, { kind: 'click', name: 'next', place: 'home' }]
  const identity = { visitor: 'visitor', visit: 'session' }
  const labels = { country: 'IT', device: 'phone' }

  for (const key of ['language', 'lang']) {
    const input = { [key]: 'it', theme: 'dark', page: 'home', source: 'a@b.test', events }
    const parsed = parseVisitData(input, rules)

    if (!parsed) {
      throw new Error('Expected a valid visit')
    }

    const { rows, expiredBefore } = visitRows(parsed, identity, labels)
    const at = expiredBefore + 365 * 86_400_000
    const prefix = [at, 'visitor', 'session']
    const suffix = ['home', 'it', 'dark', 'phone', 'IT', 'other']
    expect(rows).toStrictEqual([
      [...prefix, 'open', 'home', '', 0, ...suffix],
      [...prefix, 'view', 'home', '', 3, ...suffix],
      [...prefix, 'click', 'next', 'home', 0, ...suffix],
    ])
    const pageRows = visitRows(parsed, identity, labels, 'page').rows
    expect(pageRows[2]?.slice(1)).toStrictEqual(['visitor', 'session', 'click', 'next', 0, ...suffix])
  }
})
