import { bindD1 } from '../lib/d1-access.ts'
import { visitContext, visitRows } from './visit-context.ts'

type VisitTable = {
  name: 'events' | 'visit_events'
  /** Older tables have no place column: the page is the place. */
  location?: 'event' | 'page'
}

/** Save, erase and expire visits with one policy. The table belongs to the site. */
export function visitStore({ name, location = 'event' }: VisitTable) {
  const columns = [
    'at',
    'visitor',
    'visit',
    'kind',
    'name',
    ...(location === 'event' ? ['place'] : []),
    'seconds',
    'page',
    'language',
    'theme',
    'device',
    'country',
    'source',
  ]
  const insert = `INSERT INTO ${name} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
  const removeOld = `DELETE FROM ${name} WHERE at < ?`

  return {
    /** One batch keeps the events together and also removes the expired ones. */
    save(
      { DB }: { DB: D1Database },
      batch: Parameters<typeof visitRows>[0],
      identity: Parameters<typeof visitRows>[1],
      headers: Headers
    ) {
      const { expiredBefore, rows } = visitRows(batch, identity, headers, location)

      return DB.batch([bindD1(DB, removeOld, [expiredBefore]), ...rows.map((params) => bindD1(DB, insert, params))])
    },

    /** Remove the events of one browser when consent is withdrawn. */
    forget: ({ DB }: { DB: D1Database }, visitor: string) =>
      bindD1(DB, `DELETE FROM ${name} WHERE visitor = ?`, [visitor]).run(),

    /** Apply the same retention on days without traffic. */
    expire: ({ DB }: { DB: D1Database }, now: number) =>
      bindD1(DB, removeOld, [visitContext(new Headers(), now).expiredBefore]).run(),
  }
}
