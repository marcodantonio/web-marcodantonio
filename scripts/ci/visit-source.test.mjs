import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { URL } from 'node:url'
import { dictionary } from '../../src/i18n/index.ts'
import { explorePath, homePath, missingPath, privacyPath } from '../../src/lib/locale.ts'
import { channels, fixedSources, visitSource } from '../../worker/modules/visit-source.ts'

const file = new URL('../visits-report.sql', import.meta.url)
const sql = readFileSync(file, 'utf8')
const lists = /IN \(\/\* (\w+) \*\/[^();]*\)/gu
const labels = new Map([
  ['channels', channels],
  ['fixedSources', fixedSources],
  ['pages', [homePath, privacyPath, explorePath, missingPath].flatMap((path) => [path('it'), path('en')])],
  [
    'places',
    [
      'home',
      ...Object.keys(dictionary.en.nav).map((id) => (id === 'experience' ? 'path' : id)),
      ...dictionary.en.projects.items.map(({ short }) => `projects: ${short}`),
    ],
  ],
])

// The D1 console runs the file directly. Only refresh literal lists on explicit request.
function renderLists() {
  assert.deepEqual(
    [...sql.matchAll(lists)].map((match) => match[1]),
    ['fixedSources', 'channels', 'pages', 'places', 'places']
  )

  return sql.replaceAll(lists, (_, name) => {
    const values = labels.get(name)
    assert.ok(values)
    const literals = [...values].map((value, index) => {
      if (name === 'channels' || name === 'fixedSources') {
        assert.match(value, /^[a-z0-9._/-]+$/u)
      } else {
        assert.match(value, /^[a-zA-Z0-9._/: -]+$/u)
      }

      return `${index % 6 === 0 ? '\n      ' : ' '}'${value}'`
    })

    return `IN (/* ${name} */${literals.join(',')}\n    )`
  })
}

if (import.meta.main && process.argv[2] === '--write') {
  writeFileSync(file, renderLists())
}

test('the standalone SQL lists match the Worker in both directions', () => {
  assert.equal(readFileSync(file, 'utf8'), renderLists(), 'Run node scripts/ci/visit-source.test.mjs --write')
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
