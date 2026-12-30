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

const rules = { languages: ['it', 'en'] } as const
const open = { kind: 'open', name: 'home' } as const
const batch = { page: 'home', language: 'it', theme: 'dark', source: '', events: [open] }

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

  expect(parseVisitData({ ...batch, events: [{ ...open, extra: true }] }, rules)).toBeUndefined()
})

test('accepts only the canonical language and explicit palette', () => {
  const { language, ...fields } = batch
  expect(parseVisitData({ ...fields, lang: language }, rules)).toBeUndefined()
  expect(parseVisitData({ ...batch, lang: language }, rules)).toBeUndefined()
  expect(parseVisitData({ ...batch, theme: undefined }, rules)).toBeUndefined()
  expect(parseVisitData(batch, rules)?.language).toBe(language)
  const event = { kind: 'click', name: 'home', place: 'x'.repeat(81) }
  expect(parseVisitData({ ...batch, events: [event] }, { ...rules, maxPlace: 80 })).toBeUndefined()
})

test('does not infer clicks on page open and rejects events from other pages', () => {
  expect(visitEventsForSend([open], batch.page)).toStrictEqual([open])
  const click = { kind: 'click', name: 'home', place: 'previous' }
  const events = [open, click]
  const match = { ...rules, matchPage: true }
  expect(parseVisitData({ ...batch, events }, match)).toBeUndefined()
  const outgoing = { ...click, name: 'next', place: 'home' }
  expect(parseVisitData({ ...batch, events: [open, outgoing] }, match)?.events[1]).toMatchObject(outgoing)
})

test('checks the same raw duration on send and receive before rounding for storage', () => {
  const view = { kind: 'view', name: 'home', seconds: maxVisitSeconds - 0.25 } as const
  const events = visitEventsForSend([view], batch.page)
  expect(events).toStrictEqual([{ ...view, seconds: maxVisitSeconds }])
  expect(parseVisitData({ ...batch, events: [view] }, rules)).toBeUndefined()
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
  const view = { kind: 'view', name: 'home', seconds: 2 }
  const input = { ...batch, page: '/it', events: [open, view, { kind: 'click', name: 'next', place: 'home' }] }
  const result = parseVisitData(input, {
    ...rules,
    matchPage: true,
    page: (page) => (page === '/it' ? 'home' : 'other'),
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
})

test('projects the canonical language into the same bounded D1 rows for one visit', () => {
  const event = { kind: 'view', name: 'home', seconds: 3 }
  const events = [open, event, { kind: 'click', name: 'next', place: 'home' }]
  const identity = { visitor: 'visitor', visit: 'session' }
  const labels = { country: 'IT', device: 'phone' }

  {
    const input = { language: 'it', theme: 'dark', page: 'home', source: 'a@b.test', events }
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

test('rounds observed time at the client and rejects incomplete or unlisted events at the Worker', () => {
  const view = { kind: 'view', name: 'home', seconds: 1.6 } as const
  const click = { kind: 'click', name: 'play' } as const
  const restricted = { ...rules, pages: ['home'], clickTargets: ['play'] }
  const read = (event: unknown) => parseVisitData({ ...batch, events: [event] }, restricted)
  expect(visitEventsForSend([view], 'home')).toEqual([{ ...view, seconds: 2 }])
  expect(visitEventsForSend([click], 'home')).toBeUndefined()
  expect(visitEventsForSend([{ kind: 'view', name: 'home' }], 'home')).toBeUndefined()
  expect(visitEventsForSend([{ ...view, seconds: 0.1 }], 'home')).toBeUndefined()
  expect(parseVisitData({ ...batch, page: '' }, restricted)).toBeUndefined()
  expect(parseVisitData({ ...batch, page: 'away' }, restricted)).toBeUndefined()
  for (const event of [
    view,
    click,
    { ...open, name: 'away' },
    { ...click, place: 'away' },
    { ...click, place: 'home', name: 'secret' },
  ])
    expect(read(event)).toBeUndefined()
  expect(read({ ...click, place: 'home' })?.events[0]).toMatchObject(click)
})
