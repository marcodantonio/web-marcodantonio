import { visitLabels as list } from './visits-report-core.mjs'

// Reports project stored event labels through the site's public vocabulary.
export function chapterViews(from, { places, pages = [], stripLabelSuffix = false }) {
  const labels = list(new Set([...places, ...pages]), 'views')
  return `SELECT CASE WHEN instr(name, char(0)) = 0 AND label IN (${labels}) THEN label ELSE 'other' END AS seen,
 count(DISTINCT visit) AS visits, sum(seconds) / count(DISTINCT visit) AS seconds_each
 FROM (SELECT name, visit, seconds, ${pathOnly('name', stripLabelSuffix)} AS label ${from} AND kind = 'view')
 GROUP BY seen ORDER BY visits DESC, seconds_each DESC`
}

// Reduce URL labels before grouping so neither query data nor account identifiers enter a report.
function pathOnly(column, stripLabelSuffix = false) {
  const clean = `substr(${column}, 1, min(instr(${column} || '?', '?'), instr(${column} || '#', '#')) - 1)`
  return stripLabelSuffix ? clean : `CASE WHEN substr(${column}, 1, 1) = '/' THEN ${clean} ELSE ${column} END`
}

export function chapterClicks(
  from,
  { places, targets, anchors = [], normalizePlace = false, stripLabelSuffix = false }
) {
  const links = [...anchors]
  const allowed = new Set(targets)
  const exact = list(allowed, 'clickTargets')
  const fragment = links.length
    ? `WHEN substr(name, 1, instr(name, '#')) IN ('#', '/it#', '/en#')
        AND substr(name, instr(name, '#') + 1) IN (${list(links)})
      THEN substr(name, instr(name, '#') + 1)`
    : ''
  return `SELECT CASE
    WHEN instr(name, char(0)) > 0 THEN 'other'
${fragment ? '    ' + fragment + '\n' : ''}    ${allowed.has('mailto') ? "WHEN lower(substr(name, 1, 7)) = 'mailto:' THEN 'mailto'" : ''}
    ${allowed.has('blob') ? "WHEN lower(substr(name, 1, 5)) = 'blob:' THEN 'blob'" : ''}
    WHEN name IN (${exact}) THEN name
    WHEN target IN (${exact}) THEN target ELSE 'other' END AS clicked,
    CASE WHEN instr(place, char(0)) > 0 THEN 'other'
      WHEN place = '' THEN '' WHEN ${normalizePlace ? 'location' : 'place'} IN (${list(places, 'places')}) THEN ${normalizePlace ? 'location' : 'place'} ELSE 'other' END AS place,
    count(*) AS clicks, count(DISTINCT visit) AS visits
    FROM (SELECT name, place, visit, ${pathOnly('name', stripLabelSuffix)} AS target, ${pathOnly('place')} AS location
    ${from} AND kind = 'click')
    GROUP BY 1, 2 ORDER BY clicks DESC LIMIT 30`
}

export function chapterSections(from, labels) {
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
