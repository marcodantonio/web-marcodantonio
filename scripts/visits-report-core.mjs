import { channels, fixedSources } from '../worker/modules/visit-source.ts'
import { readD1Rows } from './ci/d1-result.mjs'

/** Quote public labels for SQL consoles that split statements on semicolons. */
export function visitLabels(values, group) {
  if (group !== undefined && (typeof group !== 'string' || !/^[a-zA-Z]+$/u.test(group))) {
    throw new Error('Invalid visit group')
  }

  const allowed =
    group === 'channels' || group === 'fixedSources' ? /^[a-z0-9._/-]+$/u : /^[a-zA-Z0-9._/: #'?!,()+&-]+$/u
  const items = [...values].map((value, index) => {
    if (typeof value !== 'string' || !allowed.test(value)) {
      throw new Error('Invalid public visit label')
    }

    const space = group && index % 6 === 0 ? '\n      ' : index ? ' ' : ''

    return `${space}'${value.replaceAll("'", "''")}'`
  })

  if (!items.length) {
    throw new Error('Missing visit labels')
  }

  return group ? `/* ${group} */${items.join(',')}\n    ` : items.join(',')
}

function sources(from, { languages }) {
  return `SELECT CASE
    WHEN label = '' THEN 'direct'
    WHEN instr(label, char(0)) > 0 THEN 'other'
    WHEN label IN (${visitLabels(fixedSources, 'fixedSources')}) THEN label
    WHEN CASE WHEN substr(label, -5) GLOB '[-_]20[0-9][0-9]' THEN substr(label, 1, length(label) - 5)
              ELSE label END IN (${visitLabels(channels, 'channels')}) THEN label
    ELSE 'other'
  END AS came_from, country, device, language, count(DISTINCT visit) AS visits
FROM (
  SELECT lower(trim(source)) AS label,
    CASE WHEN country IN ('', 'T1') OR (instr(country, char(0)) = 0 AND country GLOB '[A-Z][A-Z]')
      THEN country ELSE 'other' END AS country,
    CASE WHEN device IN ('desktop', 'phone', 'tablet') THEN device ELSE 'other' END AS device,
    CASE WHEN language IN (${visitLabels(languages)}) THEN language ELSE 'other' END AS language, visit
  ${from} AND kind = 'open'
)
GROUP BY came_from, country, device, language ORDER BY visits DESC LIMIT 20`
}

/** The CLI and standalone SQL share the same four read-only projections. */
export function buildVisitReport(dimensions) {
  const { table, siteSections } = dimensions

  if (Object.hasOwn(dimensions, 'language') || !['events', 'visit_events'].includes(table)) {
    throw new Error('Invalid visit report schema')
  }

  if (typeof siteSections !== 'function') {
    throw new Error('Missing visit projections')
  }

  const from = `FROM ${table} WHERE at > (unixepoch() - 2592000) * 1000`

  const sections = siteSections(from, dimensions)
  const projections = [
    ['seen,visits,seconds_each', 'section,visits,opens,seconds_each'],
    ['clicked,place,clicks,visits', 'destination,section,clicks,visits'],
  ]

  if (
    !Array.isArray(sections) ||
    sections.length !== projections.length ||
    !projections.every((allowed, index) => {
      const columns = sections[index]?.columns

      return (
        Array.isArray(columns) &&
        columns.every((column) => typeof column === 'string' && !column.includes(',')) &&
        allowed.includes(columns.join(','))
      )
    })
  ) {
    throw new Error('Invalid visit projections')
  }

  return [
    {
      title: 'Visits per day',
      columns: ['day', 'visitors', 'visits'],
      sql: `SELECT date(at / 1000, 'unixepoch') AS day, count(DISTINCT visitor) AS visitors, count(DISTINCT visit) AS visits ${from} GROUP BY day ORDER BY day DESC`,
    },
    {
      title: 'Where they come from',
      columns: ['came_from', 'country', 'device', 'language', 'visits'],
      sql: sources(from, dimensions),
    },
    ...sections,
  ]
}

/** Render the same statements for use in the standalone SQL console. */
export function renderVisitSql(dimensions) {
  return buildVisitReport(dimensions)
    .map(({ sql }) => sql + ';\n')
    .join('')
}

/** Keep the raw CLI adapter independent of the site's database binding. */
export function rawVisitQuery(database, execute) {
  return (target, sql, title, columns) => {
    if (!database) {
      throw new Error('Missing D1 database ID')
    }

    const flags = target === 'local' ? ['--local'] : []
    const raw = execute(['d1', 'raw', database, '--sql', sql, ...flags], {
      label: `D1 query (${target}): ${title}`,
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    try {
      const response = JSON.parse(raw)

      if (Array.isArray(response) && response.length === 1) {
        const rows = readD1Rows(response[0])
        const actual = response[0].results.columns

        if (actual.length === columns.length && columns.every((key) => actual.includes(key))) {
          return rows
        }
      }
    } catch {
      // Neither JSON syntax errors nor provider messages may expose raw values.
    }

    throw new Error(`Invalid D1 response (${target}): ${title}`)
  }
}

function isReportRow(row, columns) {
  if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== columns.length) {
    return false
  }

  return columns.every((key) => {
    const value = row[key]

    return Object.hasOwn(row, key) && (value === null || typeof value === 'string' || Number.isFinite(value))
  })
}

/** Collect every result before printing, including when a later query fails. */
export function runVisitReport(args, dimensions, query, output, remote = 'remote') {
  const [flag = '--remote'] = args

  if (args.length > 1 || (flag !== '--local' && flag !== '--remote')) {
    throw new Error('Usage: npm run stats -- [--local | --remote] (default: --remote)')
  }

  const target = flag === '--local' ? 'local' : remote
  const tables = buildVisitReport(dimensions).map(({ title, sql, columns }) => {
    const rows = query(target, sql, title, columns)

    if (!Array.isArray(rows) || !rows.every((row) => isReportRow(row, columns))) {
      throw new Error(`Invalid D1 response (${target}): ${title}`)
    }

    return { title, rows }
  })

  output.log(`D1 visits (${target})`)

  for (const { title, rows } of tables) {
    output.log(`\n${title}`)

    if (rows.length) {
      output.table(rows)
    } else {
      output.log('Nothing yet')
    }
  }
}
