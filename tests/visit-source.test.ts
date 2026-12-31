import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { expect, test, vi } from 'vitest'
import { getTranslations } from '@/i18n'
import { getCvDownloadPath } from '@/lib/cv'
import { explorePath, homePath, missingPath, privacyPath } from '@/lib/locale'
import { socialLinks } from '@/site'
import { clickPlace, clickTarget, visitPage, visitView } from '../src/lib/visit-labels.ts'
import { visits } from '../worker/modules/visits.ts'

const schema = ['0001_events', '0004_visit_events']
  .map((name) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), 'utf8'))
  .join('\n')
const [, report, viewReport, clickReport] = readFileSync(
  new URL('../scripts/visits-report.sql', import.meta.url),
  'utf8'
).split(';')
const examples = [
  ['', ''],
  ['cv', 'cv'],
  [' Launch ', 'launch'],
  ['\tlaunch\n', 'other'],
  ['launch\u00a0', 'other'],
  ['  ', ''],
  ['newsletter', 'newsletter'],
  ['newsletter-2026', 'newsletter-2026'],
  ['launch_2026', 'launch_2026'],
  ['social', 'social'],
  ['social/post', 'social/post'],
  ['social/reader', 'other'],
  ['direct', 'direct'],
  ['linkedin', 'linkedin'],
  ['www.google.com', 'www.google.com'],
  ['github.com', 'github.com'],
  ['youtube.com', 'youtube.com'],
  [' LinkedIn.COM ', 'linkedin.com'],
  ['github.com-2026', 'other'],
  ['newsletter-2026-2027', 'other'],
  ['reader@example.test', 'other'],
  ['reader%40example.test', 'other'],
  ['newsletter?email=reader@example.test', 'other'],
  ['https://example.test/reader#profile', 'other'],
  ['github.com/reader', 'other'],
  ['reader.github.com', 'other'],
  ['192.0.2.17', 'other'],
  ['391234567890', 'other'],
  ['reader-smith', 'other'],
  ['user_4731', 'other'],
  ['newsletter-123456', 'other'],
  ['token=example', 'other'],
  ['launch-2026?ref=private', 'other'],
  ['01234567-89ab-cdef-0123-456789abcdef', 'other'],
  ['abcdef0123456789abcdef0123456789', 'other'],
  ['launch-2026\0private', 'other'],
]

test.each(examples)('only saves the attribution for every event in batch %#', async (source, expected) => {
  using store = new DatabaseSync(':memory:')
  store.exec(schema)
  const db: D1Database = {
    prepare: vi.fn().mockImplementation((sql: string) => ({
      bind:
        (...values: SQLInputValue[]) =>
        () =>
          store.prepare(sql).run(...values),
    })),
    batch: vi.fn().mockImplementation((commands: (() => void)[]) => commands.map((run) => run())),
    exec: vi.fn(),
    dump: vi.fn(),
    withSession: vi.fn(),
  }

  const events = [
    { kind: 'open', name: '/it' },
    { kind: 'click', name: 'play', place: '/it' },
  ]
  const request = new Request('http://localhost/api/visits', {
    method: 'POST',
    headers: { origin: 'http://localhost', host: 'localhost', cookie: 'consent=yes' },
    body: JSON.stringify({ page: '/it', language: 'it', theme: 'dark', source, events }),
  })
  const response = await visits.save(request, { DB: db } as Env, new URL(request.url))
  expect(response.status).toBe(204)
  expect(store.prepare('SELECT source, language FROM visit_events').all()).toEqual([
    { source: expected, language: 'it' },
    { source: expected, language: 'it' },
  ])
})

test('the report groups untrusted values safely before counting distinct visits', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', ?, 'open', '/it', '', 0, '/it', 'it', 'dark', 'phone', 'IT', ?)"
  )
  const totals = new Map<string, number>()

  for (const [index, [source, expected]] of examples.entries()) {
    const label = expected || 'direct'
    totals.set(label, (totals.get(label) ?? 0) + 1)
    insert.run(Date.now(), String(index), source)
    insert.run(Date.now(), String(index), source)
  }

  const rows = db.prepare(report).all()
  expect(rows).toHaveLength(totals.size)
  expect(new Map(rows.map((row) => [row.came_from, row.visits]))).toEqual(totals)
})

test('the report counts one visit across private sources and omits old or non-opening events', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', ?, ?, '/', '', 0, '/it', 'it', 'dark', 'phone', 'IT', ?)"
  )
  const now = Date.now()
  insert.run(now, 'one', 'open', 'reader@example.test')
  insert.run(now, 'one', 'open', 'cv?reader=one')
  insert.run(now, 'two', 'open', 'https://example.test/reader')
  insert.run(now, 'three', 'click', 'launch')
  insert.run(now - 31 * 86_400_000, 'four', 'open', 'newsletter')

  expect(db.prepare(report).all()).toEqual([
    { came_from: 'other', country: 'IT', device: 'phone', language: 'it', visits: 2 },
  ])
})

test('historical source dimensions group private values without losing valid country codes', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  db.exec('PRAGMA ignore_check_constraints = ON')
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', ?, 'open', '/it', '', 0, '/', ?, 'dark', ?, ?, '')"
  )
  const now = Date.now()
  insert.run(now, 'one', 'en?private', 'phone#private', 'IT?private')
  insert.run(now, 'one', 'reader@example.test', 'private', 'IT\0private')
  insert.run(now, 'two', 'private', 'desktop?private', 'https://reader:pass@example.test')
  insert.run(now, 'one', 'it', 'tablet', 'T1')
  insert.run(now, 'two', 'en', 'desktop', '')
  const rows = db.prepare(report).all()
  expect(rows).toHaveLength(3)
  expect(rows).toEqual(
    expect.arrayContaining([
      { came_from: 'direct', country: 'other', device: 'other', language: 'other', visits: 2 },
      { came_from: 'direct', country: 'T1', device: 'tablet', language: 'it', visits: 1 },
      { came_from: 'direct', country: '', device: 'desktop', language: 'en', visits: 1 },
    ])
  )
})

test('historical views group by public name before counting visits and averaging seconds', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  db.exec('PRAGMA ignore_check_constraints = ON')
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', ?, ?, ?, '', ?, '/', 'it', 'dark', 'phone', 'IT', '')"
  )
  const now = Date.now()
  insert.run(now, 'one', 'view', '/en/privacy?email=private', 3)
  insert.run(now, 'one', 'view', '/en/privacy#private', 7)
  insert.run(now, 'two', 'view', '/en/privacy', 5)
  insert.run(now, 'one', 'view', 'projects: Vision', 6)
  insert.run(now, 'one', 'view', 'projects: Vision#private', 3)
  insert.run(now, 'two', 'view', 'https://reader:private@example.test/account', 8)
  insert.run(now, 'two', 'view', 'private?email=reader', 4)
  insert.run(now, 'three', 'view', '/en?x=1\0private', 2)
  insert.run(now, 'three', 'view', 'home\0private', 3)
  insert.run(now, 'three', 'view', '#private', 1)
  insert.run(now, 'four', 'click', 'home', 80)
  insert.run(now - 31 * 86_400_000, 'five', 'view', 'home', 90)

  expect(db.prepare(viewReport).all()).toEqual([
    { seen: 'other', visits: 2, seconds_each: 9 },
    { seen: '/en/privacy', visits: 2, seconds_each: 7 },
    { seen: 'projects: Vision', visits: 1, seconds_each: 9 },
  ])
  expect(db.prepare('SELECT count(*) AS total FROM visit_events').get()).toEqual({ total: 12 })
})

test('the Worker and view report keep every chapter, project and localized page', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', 'visit', 'view', ?, '', 2, '/', 'it', 'dark', 'phone', 'IT', '')"
  )
  const places = [
    'home',
    'about',
    'skills',
    'projects',
    'path',
    'ask',
    'contact',
    ...getTranslations('en').projects.items.map(({ short }) => `projects: ${short}`),
  ]
  const pages = (['it', 'en'] as const).flatMap((lang) => [
    homePath(lang),
    privacyPath(lang),
    explorePath(lang),
    missingPath(lang),
  ])
  const labels = [...places, ...pages]

  for (const label of labels) {
    const tagged = label + '?ref=private#reader'
    expect(visitPage(tagged)).toBe(label.startsWith('/') ? label : 'other')
    expect(visitView(tagged)).toBe(label)
    expect(visitView(label + '\0private')).toBe('other')
    insert.run(Date.now(), label)
    insert.run(Date.now(), tagged)
  }

  const rows = db.prepare(viewReport).all()
  expect(rows).toHaveLength(labels.length)
  expect(rows).toEqual(expect.arrayContaining(labels.map((seen) => ({ seen, visits: 1, seconds_each: 4 }))))
})

test('the click report groups untrusted URLs before counting visits', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', ?, 'click', ?, ?, 0, '/it', 'it', 'dark', 'phone', 'IT', '')"
  )
  const click = (visit: string, name: string, place = 'contact') => insert.run(Date.now(), visit, name, place)
  click('one', '/cv/en?email=reader@example.test')
  click('one', '/cv/en#private')
  click('two', '/cv/en')
  click('two', '/profile?email=reader@example.test')
  click('two', 'https://reader:pass@example.test/path')
  click('three', 'mailto:reader@example.test')
  click('four', 'play', '/profile?email=reader@example.test')

  const rows = db.prepare(clickReport).all()
  expect(rows).toHaveLength(4)
  expect(rows).toEqual(
    expect.arrayContaining([
      { clicked: '/cv/en', place: 'contact', clicks: 3, visits: 2 },
      { clicked: 'other', place: 'contact', clicks: 2, visits: 1 },
      { clicked: 'mailto', place: 'contact', clicks: 1, visits: 1 },
      { clicked: 'play', place: 'other', clicks: 1, visits: 1 },
    ])
  )
})

test('stored click rows keep navigation and button labels without URL details', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(schema)
  const insert = db.prepare(
    "INSERT INTO visit_events VALUES (?, 'browser', 'visit', 'click', ?, ?, 0, '/it', 'it', 'dark', 'phone', 'IT', '')"
  )
  const anchors = ['content', 'home', ...Object.keys(getTranslations('en').nav)]
  const paths = (['it', 'en'] as const).flatMap((lang) => [
    homePath(lang),
    privacyPath(lang),
    explorePath(lang),
    getCvDownloadPath(lang),
  ])
  const controls = [
    ...paths,
    ...socialLinks.map(({ href }) => href),
    ...['', '/', '/en'].flatMap((base) => anchors.map((id) => `${base}#${id}`)),
    ...getTranslations('en').ask.chips,
    '3D scene',
  ]
  const cases = [
    ...controls.map((name) => [name, name]),
    ['/it/privacy#reader', '/it/privacy'],
    ['https://github.com/marcodantonio?ref=private', 'https://github.com/marcodantonio'],
    ['blob:https://example.test/unique-id', 'blob'],
    ['//example.test/reader', 'other'],
    ['#reader', 'other'],
    ['reader%40example.test', 'other'],
    ['play\0private', 'other'],
    ['reader@example.test', 'other'],
    ['profile?private', 'other'],
    ['39000000000', 'other'],
    ['MAILTO:reader@example.test', 'mailto'],
    ['tel:1234', 'other'],
    ['data:text/plain,private', 'other'],
  ]
  const query = db.prepare(clickReport)
  const clear = db.prepare('DELETE FROM visit_events')

  for (const [name, clicked] of cases) {
    clear.run()
    insert.run(Date.now(), name, 'projects: AI agents')
    expect(clickTarget(name)).toBe(clicked)
    expect(query.get()).toEqual({ clicked, place: 'projects: AI agents', clicks: 1, visits: 1 })
  }

  for (const { short } of getTranslations('en').projects.items) {
    const place = `projects: ${short}`
    clear.run()
    insert.run(Date.now(), 'play', place)
    expect(clickPlace(place)).toBe(place)
    expect(query.get()?.place).toBe(place)
  }
})
