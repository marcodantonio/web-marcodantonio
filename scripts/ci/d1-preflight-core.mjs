import { runCf } from './cf-command.mjs'
import { d1Failed, readD1Rows } from './d1-result.mjs'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu

/** @param {string[]} argv @param {(target:string)=>string} defaultName */
export function parsePreflightArguments(argv, defaultName) {
  const seen = new Set()
  let target = null
  let environment = null
  let database

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    const name = argument.includes('=') ? argument.slice(0, argument.indexOf('=')) : argument
    const inlineValue = argument.includes('=') ? argument.slice(argument.indexOf('=') + 1) : null

    if (!['--target', '--env', '--db'].includes(name)) {
      throw new Error('Unknown D1 preflight argument')
    }

    if (seen.has(name)) {
      throw new Error('Duplicate D1 preflight argument')
    }

    seen.add(name)
    const value = inlineValue ?? argv[++index]

    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for ${name}`)
    }

    if (name === '--target') {
      target = value
    }

    if (name === '--env') {
      environment = value
    }

    if (name === '--db') {
      database = value
    }
  }

  if (!target) {
    throw new Error('Missing --target')
  }

  if (environment !== target) {
    throw new Error('--env must be supplied and match --target')
  }

  const configured = defaultName(target)
  database ??= configured

  if (!/^[A-Za-z0-9_-]{1,64}$/u.test(database)) {
    throw new Error('--db is invalid')
  }

  return {
    target,
    environment,
    database,
  }
}

/** @param {string} raw @param {string} label */
function parseJsonOutput(raw, label) {
  try {
    return JSON.parse(raw)
  } catch {
    throw new Error(`${label} returned invalid JSON`)
  }
}

/** @param {string} raw */
export function parseBookmark(raw) {
  const value = parseJsonOutput(raw, 'D1 Time Travel info')
  const candidates = Array.isArray(value) ? value : [value]

  if (candidates.some((candidate) => d1Failed(candidate) || d1Failed(candidate?.result))) {
    throw new Error('D1 Time Travel info failed')
  }

  const [candidate] = candidates
  const bookmarks = [candidate?.bookmark, candidate?.result?.bookmark].filter((item) => item !== undefined)
  const [bookmark] = bookmarks

  if (
    candidates.length !== 1 ||
    bookmarks.length !== 1 ||
    typeof bookmark !== 'string' ||
    !/^[!-~]+$/u.test(bookmark)
  ) {
    throw new Error('D1 Time Travel info did not return a unique valid bookmark')
  }

  return bookmark
}

/** @param {string} raw */
function parseDatabaseList(raw) {
  const value = parseJsonOutput(raw, 'D1 database list')

  if (
    !Array.isArray(value) ||
    value.some((item) => !item || typeof item.name !== 'string' || !item.name.trim() || d1Failed(item))
  ) {
    throw new Error('D1 database list payload is malformed')
  }

  return value
}

/** @param {{ database: string }} options @param {string} configuredId */
export function readRemoteDatabaseId(options, configuredId) {
  if (typeof configuredId !== 'string' || !UUID_PATTERN.test(configuredId)) {
    throw new Error('Invalid configured D1 UUID')
  }

  const databases = parseDatabaseList(runCf(['d1', 'list', '--name', options.database]))
  const matches = databases.filter((database) => database && database.name === options.database)

  if (matches.length !== 1) {
    throw new Error(`D1 target ${options.database} is not uniquely present in Cloudflare`)
  }

  const { uuid, id } = matches[0]

  if (uuid !== undefined && id !== undefined && uuid !== id) {
    throw new Error('Cloudflare D1 list returned conflicting identifiers')
  }

  const remoteId = uuid ?? id

  if (typeof remoteId !== 'string' || !UUID_PATTERN.test(remoteId)) {
    throw new Error('Cloudflare D1 list returned no valid UUID')
  }

  if (remoteId !== configuredId) {
    throw new Error('Configured D1 UUID does not match the Cloudflare target')
  }

  return remoteId
}

/** @param {string} id @param {string} sql @param {string[]} expected @param {boolean} local */
export function query(id, sql, expected, local) {
  const raw = runCf(['d1', 'raw', id, `--sql=${sql}`, ...(local ? ['--local'] : [])], { label: 'D1 preflight query' })
  const payload = parseJsonOutput(raw, 'D1 preflight query')

  if (!Array.isArray(payload) || payload.length !== 1) {
    throw new Error('D1 preflight payload is malformed: expected one result')
  }

  const [entry] = payload
  const rows = readD1Rows(entry, 'D1 preflight query')
  const { columns } = entry.results

  if (columns.length !== expected.length || !expected.every((name) => columns.includes(name))) {
    throw new Error('D1 preflight payload is malformed: unexpected projection')
  }

  return rows
}

/** An absent ledger differs from a malformed entry. @param {string} id @param {boolean} local */
export function readHistory(id, local) {
  return query(id, 'SELECT name FROM d1_migrations ORDER BY id', ['name'], local).map(({ name }) => {
    if (typeof name !== 'string' || !name.trim()) {
      throw new Error('D1 migration history contains an invalid row')
    }

    return name
  })
}

/** SQLite only folds ASCII in identifiers. @param {string} name */
export function sqliteIdentifier(name) {
  return name.replace(/[A-Z]/gu, (letter) => letter.toLowerCase())
}

/** Check even the provider's internal tables before filtering.
 * @param {Array<{type:unknown,name:unknown,sql:unknown}>} rows
 */
export function validateCatalog(rows) {
  const keys = new Set()

  for (const row of rows) {
    if (
      !row ||
      typeof row.type !== 'string' ||
      !['table', 'index', 'trigger', 'view'].includes(row.type) ||
      typeof row.name !== 'string' ||
      !row.name.trim() ||
      row.name.includes('\0') ||
      (row.sql !== null && (typeof row.sql !== 'string' || !row.sql.trim() || row.sql.includes('\0')))
    ) {
      throw new Error('Invalid D1 schema object')
    }

    const key = row.type + ':' + sqliteIdentifier(row.name)

    if (keys.has(key)) {
      throw new Error('Duplicate D1 schema object')
    }

    keys.add(key)
  }
}
