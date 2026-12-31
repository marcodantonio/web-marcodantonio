import { expect, test, vi } from 'vitest'
import { visitStore } from '../worker/modules/visit-store'

const batch = {
  page: '/it',
  language: 'it',
  theme: 'light',
  source: '',
  events: [{ kind: 'click', name: '/en', place: 'hero', seconds: 9 }],
} as const

function database() {
  const statements: Array<{ sql: string; params: unknown[] }> = []
  const DB = {
    prepare: (sql: string) => ({
      bind(...params: unknown[]) {
        statements.push({ sql, params })

        return { run: vi.fn() }
      },
    }),
    batch: vi.fn(),
  } as unknown as D1Database

  return { DB, statements }
}

test.each([
  ['event', 13],
  ['page', 12],
] as const)('saves one value for each column when the place comes from the %s', async (location, columns) => {
  const { DB, statements } = database()
  await visitStore({ name: 'visit_events', location }).save(
    { DB },
    { ...batch, events: [...batch.events] },
    { visitor: 'browser', visit: 'session' },
    new Headers({ 'cf-ipcountry': 'IT' })
  )
  const [expired, insert] = statements
  expect(expired?.sql).toBe('DELETE FROM visit_events WHERE at < ?')
  expect(insert?.sql.match(/\(([^)]*)\) VALUES/u)?.[1]?.split(', ')).toHaveLength(columns)
  expect(insert?.sql.split('?')).toHaveLength(columns + 1)
  expect(insert?.params).toHaveLength(columns)
  expect(insert?.sql.includes('place')).toBe(location === 'event')
  expect(DB.batch).toHaveBeenCalledOnce()
})

test('erases one browser and expires old events in the same table', async () => {
  const { DB, statements } = database()
  const store = visitStore({ name: 'events' })
  const now = Date.now()
  await store.forget({ DB }, 'browser')
  await store.expire({ DB }, now)
  expect(statements[0]).toEqual({ sql: 'DELETE FROM events WHERE visitor = ?', params: ['browser'] })
  expect(statements[1]?.sql).toBe('DELETE FROM events WHERE at < ?')
  expect(statements[1]?.params[0]).toBeLessThan(now)
})
