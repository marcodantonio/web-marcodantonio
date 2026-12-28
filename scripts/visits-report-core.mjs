import { channels, fixedSources } from '../worker/modules/visit-source.ts'
import { readD1Rows } from './ci/d1-result.mjs'

// Only allow public literals. The standalone file also runs in consoles that split on semicolons.
function list(values, group) {
  const allowed = group === 'channels' || group === 'fixedSources' ? /^[a-z0-9._/-]+$/u : /^[a-zA-Z0-9._/: #'-]+$/u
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

function sources(from, { language, languages }) {
  return `SELECT CASE
    WHEN label = '' THEN 'direct'
    WHEN instr(label, char(0)) > 0 THEN 'other'
    WHEN label IN (${list(fixedSources, 'fixedSources')}) THEN label
    WHEN CASE WHEN substr(label, -5) GLOB '[-_]20[0-9][0-9]' THEN substr(label, 1, length(label) - 5)
              ELSE label END IN (${list(channels, 'channels')}) THEN label
    ELSE 'other'
  END AS came_from, country, device, ${language}, count(DISTINCT visit) AS visits
FROM (
  SELECT lower(trim(source)) AS label,
    CASE WHEN country IN ('', 'T1') OR (instr(country, char(0)) = 0 AND country GLOB '[A-Z][A-Z]')
      THEN country ELSE 'other' END AS country,
    CASE WHEN device IN ('desktop', 'phone', 'tablet') THEN device ELSE 'other' END AS device,
    CASE WHEN ${language} IN (${list(languages)}) THEN ${language} ELSE 'other' END AS ${language}, visit
  ${from} AND kind = 'open'
)
GROUP BY came_from, country, device, ${language} ORDER BY visits DESC LIMIT 20`
}

function pageViews(from, { pages, includeOpens }) {
  const section = includeOpens ? 'section' : 'seen'
  const opens = includeOpens ? " sum(kind = 'open') AS opens,\n " : ''

  return `SELECT CASE WHEN page IN (${list(pages)})
    THEN page ELSE 'other' END AS ${section},
  count(DISTINCT visit) AS visits,${opens} sum(seconds) / count(DISTINCT visit) AS seconds_each
${from} AND kind IN ('open', 'view')
GROUP BY ${section} ORDER BY visits DESC, seconds_each DESC`
}

function pageClicks(from, { pages, targets, includeOpens }) {
  // The original section schema has no place column. Otherwise group by the sanitized projection.
  const [clicked, origin, section] = includeOpens ? ['destination', 'page', 'section'] : ['clicked', 'place', 'place']

  return `SELECT CASE WHEN name IN (${list(targets)})
    THEN name ELSE 'other' END AS ${clicked},
  CASE WHEN ${origin} IN (${list(pages)})
    THEN ${origin} ELSE 'other' END AS ${section},
  count(*) AS clicks, count(DISTINCT visit) AS visits
${from} AND kind = 'click'
GROUP BY ${clicked}, ${includeOpens ? 'section' : '2'} ORDER BY clicks DESC LIMIT 30`
}

// Strip URL details before grouping legacy rows, so distinct visits are counted only once.
const path = (field) => `substr(${field}, 1, min(instr(${field} || '?', '?'), instr(${field} || '#', '#')) - 1)`

function chapterViews(from, { pages, places, stripLabelSuffix }) {
  const labels = list(places, 'places')

  if (stripLabelSuffix) {
    return `SELECT CASE
    WHEN label IN (${list(pages, 'pages')}) OR label IN (${labels}) THEN label
    ELSE 'other'
  END AS seen, count(DISTINCT visit) AS visits, sum(seconds) / count(DISTINCT visit) AS seconds_each
FROM (
  SELECT visit, seconds, CASE WHEN instr(name, char(0)) = 0
    THEN ${path('name')}
  END AS label
  ${from} AND kind = 'view'
)
GROUP BY seen ORDER BY visits DESC, seconds_each DESC`
  }

  return `SELECT CASE WHEN label IN (${labels}) THEN label ELSE 'other' END AS seen,
  count(DISTINCT visit) AS visits, sum(seconds) / count(DISTINCT visit) AS seconds_each
FROM (
  SELECT CASE
    WHEN instr(name, char(0)) THEN 'other'
    WHEN substr(name, 1, 1) = '/' THEN ${path('name')}
    ELSE name END AS label, visit, seconds
  ${from} AND kind = 'view'
)
GROUP BY seen ORDER BY visits DESC, seconds_each DESC`
}

function chapterClicks(from, { places, targets, externalTargets, anchors, homes, allowButtonText }) {
  const hashes = [...anchors].map((id) => {
    if (typeof id !== 'string' || !/^[a-z]+$/u.test(id)) {
      throw new Error('Invalid visit anchor')
    }

    return '#' + id
  })

  const schemes = `WHEN lower(substr(name, 1, 7)) = 'mailto:' THEN 'mailto'
    WHEN lower(substr(name, 1, 5)) = 'blob:' THEN 'blob'`
  const totals = `CASE WHEN location = '' OR location IN (${list(places, 'places')}) THEN location ELSE 'other' END AS place,
  count(*) AS clicks, count(DISTINCT visit) AS visits`

  if (allowButtonText) {
    return `SELECT CASE /* Apply visit-click rules before grouping historical rows. */
    WHEN instr(name, char(0)) > 0 THEN 'other'
    ${schemes}
    WHEN target IN ('', ${list(homes)}) AND substr(name, length(target) + 1) IN (
      ${list(hashes)}
    ) THEN name
    WHEN target IN (
      ${list(targets)},
      ${list(externalTargets)}
    ) THEN target
    WHEN name GLOB '*[a-zA-Z]*' AND name NOT GLOB '*[^a-zA-Z0-9 ,.''!()+&?-]*'
      AND instr(name, '?') IN (0, length(name)) THEN name
    ELSE 'other'
  END AS clicked,
  ${totals}
FROM (
  SELECT name, place AS location, visit,
    ${path('name')} AS target
  ${from} AND kind = 'click'
)
GROUP BY clicked, place ORDER BY clicks DESC LIMIT 30`
  }

  return `SELECT CASE WHEN target IN (${list(targets, 'clickTargets')}) THEN target ELSE 'other' END AS clicked,
  ${totals}
FROM (
  SELECT CASE
    WHEN instr(name, char(0)) THEN 'other'
    ${schemes}
    WHEN instr(name, '#') AND substr(name, 1, instr(name, '#') - 1) IN ('', ${list(homes)})
      AND substr(name, instr(name, '#')) IN (${list(hashes, 'anchors')}) THEN substr(name, instr(name, '#') + 1)
    WHEN substr(name, 1, 1) = '/' THEN ${path('name')}
    ELSE name END AS target,
    CASE
      WHEN instr(place, char(0)) THEN 'other'
      WHEN substr(place, 1, 1) = '/' THEN ${path('place')}
      ELSE place END AS location, visit
  ${from} AND kind = 'click'
)
GROUP BY clicked, place ORDER BY clicks DESC LIMIT 30`
}

/** The CLI and standalone SQL share the same four read-only projections. */
export function buildVisitReport(dimensions) {
  const { table, language, includeOpens, places } = dimensions

  if (!['events', 'visit_events'].includes(table) || !['lang', 'language'].includes(language)) {
    throw new Error('Invalid visit report schema')
  }

  const from = `FROM ${table} WHERE at > (unixepoch() - 2592000) * 1000`

  return [
    {
      title: 'Visits per day',
      columns: ['day', 'visitors', 'visits'],
      sql: `SELECT date(at / 1000, 'unixepoch') AS day, count(DISTINCT visitor) AS visitors, count(DISTINCT visit) AS visits ${from} GROUP BY day ORDER BY day DESC`,
    },
    {
      title: 'Where they come from',
      columns: ['came_from', 'country', 'device', language, 'visits'],
      sql: sources(from, dimensions),
    },
    {
      title: places ? 'Chapters seen' : includeOpens ? 'Public pages' : 'Pages seen',
      columns: includeOpens ? ['section', 'visits', 'opens', 'seconds_each'] : ['seen', 'visits', 'seconds_each'],
      sql: places ? chapterViews(from, dimensions) : pageViews(from, dimensions),
    },
    {
      title: places ? 'Buttons used' : includeOpens ? 'Public links' : 'Links used',
      columns: includeOpens ? ['destination', 'section', 'clicks', 'visits'] : ['clicked', 'place', 'clicks', 'visits'],
      sql: places ? chapterClicks(from, dimensions) : pageClicks(from, dimensions),
    },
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
