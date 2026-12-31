import { bindD1 } from '../lib/d1-access.ts'
import { visitContext, visitRows } from './visit-context.ts'

const insert = `INSERT INTO visit_events
  (at, visitor, visit, kind, name, place, seconds, page, language, theme, device, country, source)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
const removeOld = 'DELETE FROM visit_events WHERE at < ?'

/** Save, erase and expire visits with one policy and one table. */
export const visitStore = {
  /** One batch keeps the events together and also removes the expired ones. */
  save(
    { DB }: { DB: D1Database },
    batch: Parameters<typeof visitRows>[0],
    identity: Parameters<typeof visitRows>[1],
    headers: Headers
  ) {
    const { expiredBefore, rows } = visitRows(batch, identity, headers)

    return DB.batch([bindD1(DB, removeOld, [expiredBefore]), ...rows.map((params) => bindD1(DB, insert, params))])
  },

  /** Remove the events of one browser when consent is withdrawn. */
  forget: ({ DB }: { DB: D1Database }, visitor: string) =>
    bindD1(DB, 'DELETE FROM visit_events WHERE visitor = ?', [visitor]).run(),

  /** Apply the same retention on days without traffic. */
  expire: ({ DB }: { DB: D1Database }, now: number) =>
    bindD1(DB, removeOld, [visitContext(new Headers(), now).expiredBefore]).run(),
}
