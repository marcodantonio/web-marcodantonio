import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { countryOf, deviceOf, parseVisitData } from '../../src/lib/visit-data.ts'
import { forgetSiteVisits, startSiteVisits } from '../../src/lib/visit-tracking.ts'
import { visitContext, visitSessionSeconds } from '../../worker/modules/visit-context.ts'
import { buildVisitReport, runVisitReport, visitLabels } from '../visits-report-core.mjs'
import { dimensions } from '../visits-report-dimensions.mjs'

const rules = { languages: ['it', 'en'], maxPlace: 80 }
const view = { kind: 'view', name: 'home', seconds: 13 }
const data = { source: '', page: 'home', language: 'it', theme: 'dark', events: [view] }

test('bounded input projects only known fields and rejects a bad batch as a whole', () => {
  const events = [{ ...view, text: 'private' }]
  assert.equal(parseVisitData({ ...data, events }, rules), undefined)
  assert.equal(parseVisitData({ ...data, ip: 'private' }, rules), undefined)
  assert.deepEqual(parseVisitData({ ...data, source: 'private@invalid' }, rules), {
    ...data,
    source: 'other',
    events: [{ kind: 'view', name: 'home', seconds: 13, place: '' }],
  })

  for (const event of [
    null,
    [],
    { ...view, kind: 'unknown' },
    { ...view, place: 'a'.repeat(81) },
    { ...view, name: '' },
    { ...view, name: 'x'.repeat(201) },
    { ...view, seconds: NaN },
    { ...view, seconds: -1 },
    { ...view, seconds: 86401 },
  ]) {
    assert.equal(parseVisitData({ ...data, events: [view, event] }, rules), undefined)
  }

  for (const change of [
    { events: [] },
    { events: new Array(51).fill(view) },
    { language: 'unknown' },
    { source: 'x'.repeat(201) },
    { theme: 'unknown' },
  ]) {
    assert.equal(parseVisitData({ ...data, ...change }, rules), undefined)
  }

  assert.equal(parseVisitData({ ...data, events: new Array(50).fill(view) }, rules).events.length, 50)
  assert.equal(countryOf('IT\0private'), 'other')
  assert.equal(countryOf('T1'), 'T1')
  assert.equal(deviceOf('Android'), 'tablet')
  assert.equal(deviceOf('Android Mobile'), 'phone')
})

test('the adapter reads dimensions after consent and sends only a public opening label', async () => {
  const calls = []
  const tab = Object.assign(new EventTarget(), { location: new URL('https://example.test/private?utm_source=Launch') })
  const page = Object.assign(new EventTarget(), { cookie: 'consent=yes; consent=yes', referrer: '' })
  const request = async (url, options) => {
    calls.push({ url, ...options })

    return new Response(null, { status: 204 })
  }

  const options = {
    request,
    page: () => 'home',
    language: () => 'it',
    theme: () => 'dark',
    placeNow: () => 'home',
    nameOf: () => null,
  }

  globalThis.window = tab
  globalThis.document = page

  try {
    startSiteVisits(options)()
    assert.equal(calls.length, 0)
    page.cookie = 'consent=yes'
    const stop = startSiteVisits(options)
    page.cookie = 'consent=no'
    stop()
    await forgetSiteVisits(request)
    assert.deepEqual(
      calls.map(({ method }) => method),
      ['POST', 'DELETE']
    )
    assert.equal(calls[0].url, '/api/visits')
    assert.equal(calls[0].referrerPolicy, 'origin')
    assert.equal(calls[0].keepalive, true)
    assert.equal(calls[0].headers['Content-Type'], 'application/json')
    assert.ok(!Object.hasOwn(calls[1], 'body'))

    for (const call of calls) {
      assert.equal(call.credentials, 'same-origin')
      assert.equal(call.mode, 'same-origin')
      assert.equal(call.redirect, 'error')
    }

    assert.deepEqual(JSON.parse(calls[0].body), {
      page: 'home',
      language: 'it',
      theme: 'dark',
      source: 'launch',
      events: [{ kind: 'open', name: 'home' }],
    })
  } finally {
    delete globalThis.window
    delete globalThis.document
  }
})

test('storage receives coarse dimensions and one timestamp for the entire batch', () => {
  const headers = new Headers({ 'cf-ipcountry': 'IT', 'user-agent': 'Android Mobile private', cookie: 'private' })
  const at = 1800000000000
  const expected = { at, expiredBefore: at - 365 * 86400000, country: 'IT', device: 'phone' }
  assert.equal(visitSessionSeconds, 1800)
  assert.deepEqual(visitContext(headers, at), expected)
  assert.deepEqual(visitContext({ country: 'IT', device: 'phone' }, at), expected)
  assert.deepEqual(visitContext({ country: 'private', device: 'private' }, at), {
    ...expected,
    country: 'other',
    device: 'other',
  })
  assert.equal(visitContext(new Headers(), at).country, '')
})

test('no report prints unexpected fields or nested values even from the last query', () => {
  const sections = buildVisitReport(dimensions)
  const last = sections.at(-1)
  assert.ok(last)
  const valid = Object.fromEntries(last.columns.map((key) => [key, 1]))

  for (const row of [{ ...valid, visitor: 'private' }, { ...valid, clicks: { secret: 'private' } }, {}]) {
    const printed = []
    const capture = { log: (line) => printed.push(line), table: (rows) => printed.push(rows) }
    const query = (_target, _sql, title) => (title === last.title ? [row] : [])
    assert.throws(() => runVisitReport(['--local'], dimensions, query, capture), {
      message: 'Invalid D1 response (local): ' + last.title,
    })
    assert.deepEqual(printed, [])
  }
})

test('missing site projections cannot silently select another reporting schema', () => {
  assert.throws(() => buildVisitReport({ ...dimensions, siteSections: undefined }), /Missing visit projections/u)
})

test('the local report groups sanitized dimensions before counting distinct visits', () => {
  const db = new DatabaseSync(':memory:')
  const { table } = dimensions
  const language = 'language'
  const printed = []

  try {
    db.exec(
      `CREATE TABLE ${table} (at, visitor, visit, kind, source, country, device, ${language}, page, place, name, seconds)`
    )
    const insert = db.prepare(`INSERT INTO ${table} VALUES
      ((unixepoch() - ?) * 1000, 'visitor', ?, ?, ?, 'IT', 'phone', 'it', '/', '/', ?, 0)`)

    for (const label of ['/private?a', '/private?b']) {
      insert.run(0, 'session', 'open', label, '/')
      insert.run(0, 'session', 'click', '', label)
    }

    insert.run(31 * 86400, 'expired', 'open', '', '/')
    runVisitReport(['--local'], dimensions, (_target, sql) => db.prepare(sql).all(), {
      log: () => {},
      table: (rows) => printed.push(rows),
    })
    assert.equal(printed[0][0].visits, 1)
    assert.deepEqual(
      printed[1].map((row) => ({ ...row })),
      [{ came_from: 'other', country: 'IT', device: 'phone', [language]: 'it', visits: 1 }]
    )
    const clicks = printed.at(-1)
    assert.equal(clicks.length, 1)
    assert.equal(clicks[0].clicked ?? clicks[0].destination, 'other')
    assert.equal(clicks[0].clicks, 2)
    assert.equal(clicks[0].visits, 1)
  } finally {
    db.close()
  }
})

test('SQL labels escape apostrophes and cannot break out of a group comment', () => {
  assert.equal(visitLabels(["What's new"]), "'What''s new'")
  assert.throws(() => visitLabels(['home'], 'places */; SELECT 1'), /Invalid visit group/u)
})

test('a report cannot add raw identifiers to a site projection', () => {
  const siteSections = (...args) => {
    const sections = dimensions.siteSections(...args)
    sections[0].columns.push('visitor')

    return sections
  }

  assert.throws(() => buildVisitReport({ ...dimensions, siteSections }), /Invalid visit projections/u)
})
