export type DbParam = string | number | null

type Database<Query> = {
  prepare(sql: string): { bind(...params: DbParam[]): Query }
}

/** Keep values separate from SQL and retain the driver's bound query type. */
export function bindD1<Query>(db: Database<Query>, sql: string, params: readonly DbParam[] = []): Query {
  return db.prepare(sql).bind(...params)
}
