import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'

const folder = new URL('../migrations/', import.meta.url)
const files = readdirSync(folder).toSorted()
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8')
const moved = files.find((name) => name.endsWith('_visit_events.sql'))!

/** A database of the previous release with one valid visit and one row of choice. */
function previous(language: string, seconds: number) {
  const database = new DatabaseSync(':memory:')
  const created = files.find((name) => name.endsWith('_events.sql') && name !== moved)!
  database.exec(read(created))
  const insert = database.prepare(
    `INSERT INTO events VALUES (?, 'visitor', 'visit', 'view', 'home', '', ?, '/', ?, 'light', 'phone', 'IT', '')`
  )
  insert.run(1, 0, 'it')
  insert.run(2, seconds, language)

  return database
}

/** D1 applies a file as one transaction. */
function migrate(database: DatabaseSync) {
  database.exec('BEGIN')

  try {
    database.exec(read(moved))
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

test('the migration keeps every valid visit', () => {
  const database = previous('en', 86_400)
  const before = database.prepare('SELECT * FROM events ORDER BY at').all()
  migrate(database)
  expect(database.prepare('SELECT * FROM visit_events ORDER BY at').all()).toEqual(before)
})

test('a visit that breaks a rule stops the migration and nothing is lost', () => {
  const database = previous('fr', 0)
  expect(() => migrate(database)).toThrow(/CHECK constraint failed/u)
  expect(database.prepare('SELECT count(*) AS rows FROM events').get()).toEqual({ rows: 2 })
})
