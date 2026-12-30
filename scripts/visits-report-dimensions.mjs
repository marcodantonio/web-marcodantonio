import { anchors, externalTargets, pages, pathsAndDownloads, places, visitLocale } from '../src/lib/visit-labels.ts'
import { visitLabels as list } from './visits-report-core.mjs'

// Strip URL details before grouping legacy rows, so distinct visits are counted only once.
const path = (field) => `substr(${field}, 1, min(instr(${field} || '?', '?'), instr(${field} || '#', '#')) - 1)`

function chapterViews(from, { pages, places }) {
  const labels = list(places, 'places')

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

function chapterClicks(from, { places, targets, externalTargets, anchors, homes }) {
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

/** The historical table, grouping columns and public labels for this site. */
export const dimensions = {
  siteSections,
  table: 'events',
  language: 'lang',
  languages: visitLocale.languages,
  pages,
  places,
  anchors,
  homes: ['/', '/en'],
  targets: pathsAndDownloads,
  externalTargets,
}

function siteSections(from, labels) {
  return [
    {
      title: 'Chapters seen',
      columns: ['seen', 'visits', 'seconds_each'],
      sql: chapterViews(from, labels),
    },
    {
      title: 'Buttons used',
      columns: ['clicked', 'place', 'clicks', 'visits'],
      sql: chapterClicks(from, labels),
    },
  ]
}
