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

test('saves one value for each column', async () => {
  const { DB, statements } = database()
  await visitStore.save(
    { DB },
    { ...batch, events: [...batch.events] },
    { visitor: 'browser', visit: 'session' },
    new Headers({ 'cf-ipcountry': 'IT' })
  )
  const [expired, insert] = statements
  expect(expired?.sql).toBe('DELETE FROM visit_events WHERE at < ?')
  expect(insert?.sql.match(/\(([^)]*)\)\s+VALUES/u)?.[1]?.split(', ')).toHaveLength(13)
  expect(insert?.sql.split('?')).toHaveLength(14)
  expect(insert?.params).toHaveLength(13)
  expect(DB.batch).toHaveBeenCalledOnce()
})

test('erases one browser and expires old events in the same table', async () => {
  const { DB, statements } = database()
  const now = Date.now()
  await visitStore.forget({ DB }, 'browser')
  await visitStore.expire({ DB }, now)
  expect(statements[0]).toEqual({ sql: 'DELETE FROM visit_events WHERE visitor = ?', params: ['browser'] })
  expect(statements[1]?.sql).toBe('DELETE FROM visit_events WHERE at < ?')
  expect(statements[1]?.params[0]).toBeLessThan(now)
})
