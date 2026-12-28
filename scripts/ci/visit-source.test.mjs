import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { URL } from 'node:url'
import { channels, fixedSources, visitSource } from '../../worker/modules/visit-source.ts'

import { readBatch } from '../../src/lib/visit-batch.ts'
import { visitLocale } from '../../src/lib/visit-labels.ts'
import { buildVisitReport, renderVisitSql } from '../visits-report-core.mjs'
import { dimensions } from '../visits-report-dimensions.mjs'

const file = new URL('../visits-report.sql', import.meta.url)
const sql = renderVisitSql(dimensions)

if (import.meta.main && process.argv[2] === '--write') {
  writeFileSync(file, sql)
}

test('the portfolio retains its lang field and place limit while reducing private paths', () => {
  const event = { kind: 'click', name: '/cv/it?private', place: 'contact' }
  const input = { page: '/en?private', lang: 'it', theme: 'dark', source: 'cv?private', events: [event] }
  assert.deepEqual(readBatch(JSON.stringify(input)), {
    page: '/en',
    lang: 'it',
    theme: 'dark',
    source: 'other',
    events: [{ kind: 'click', name: '/cv/it', place: 'contact', seconds: 0 }],
  })
  assert.equal(readBatch(JSON.stringify({ ...input, events: [{ ...event, place: 'x'.repeat(81) }] })), null)
})

test('standalone SQL matches all four generated aggregate queries', () => {
  assert.equal(readFileSync(file, 'utf8'), sql, 'Run node scripts/ci/visit-source.test.mjs --write')
  const sections = buildVisitReport(dimensions)
  assert.equal(sections.length, 4)

  for (const section of sections) {
    assert.match(section.sql, /^SELECT\b/u)
    assert.match(section.sql, /WHERE at > \(unixepoch\(\) - 2592000\) \* 1000/u)
    assert.doesNotMatch(section.sql, /;|\b(?:INSERT|UPDATE|DELETE FROM|DROP|ALTER|PRAGMA)\b/iu)
    assert.ok(section.sql.includes(`FROM ${dimensions.table} WHERE`))
  }
})

test('the generator refuses unexpected identifiers and SQL in public labels', () => {
  assert.throws(() => buildVisitReport({ ...dimensions, table: 'events; DROP TABLE events' }))
  assert.throws(() => buildVisitReport({ ...dimensions, language: 'private' }))
  assert.throws(() => buildVisitReport({ ...dimensions, targets: ['ok', 'private; SELECT 1'] }))
})

test('the Worker and SQLite agree on every source, campaign year and private suffix', () => {
  using db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../../migrations/0001_events.sql', import.meta.url), 'utf8'))
  const report = db.prepare(readFileSync(file, 'utf8').split(';')[1])
  const insert = db.prepare(
    "INSERT INTO events VALUES (?, 'browser', 'session', 'open', '/', '', 0, '/', 'it', 'dark', 'phone', 'IT', ?)"
  )
  const clear = db.prepare('DELETE FROM events')

  function check(input, expected) {
    assert.equal(visitSource(input), expected, input)
    clear.run()
    insert.run(Date.now(), input)
    assert.equal(report.get().came_from, expected || 'direct', input)
  }

  check('', '')

  for (const label of [...channels, ...fixedSources]) {
    check(label, label)
    check(' ' + label.toUpperCase() + ' ', label)

    for (let year = 1999; year <= 2100; year++) {
      const allowed = channels.has(label) && year >= 2000 && year <= 2099

      for (const separator of ['-', '_']) {
        const campaign = `${label}${separator}${year}`
        check(campaign, allowed ? campaign : 'other')
      }
    }

    for (const suffix of [
      '?id=private',
      '/someone',
      '@example.test',
      '%40example.test',
      '#private',
      '-678123',
      '.2026',
      '-20a6',
      '-202',
      '-20260',
      '-2026\0private',
      '.private',
      '-2026-2027',
    ]) {
      check(label + suffix, 'other')
    }
  }
})

test('the public batch and report use the same local language key and accepted languages', () => {
  assert.equal(visitLocale.languageKey, 'lang')
  assert.equal(dimensions.language, visitLocale.languageKey)
  assert.deepEqual(dimensions.languages, visitLocale.languages)

  for (const language of visitLocale.languages) {
    const page = '/'
    const input = {
      page,
      [visitLocale.languageKey]: language,
      theme: 'light',
      source: '',
      events: [{ kind: 'open', name: page }],
    }

    const batch = readBatch(JSON.stringify(input))
    assert.equal(batch?.lang, language)
  }
})
