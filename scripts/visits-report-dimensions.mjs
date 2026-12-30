import { enLabels } from '../src/i18n/control-labels.ts'
import { chapterSections } from './visits-report-chapters.mjs'
import { anchors, externalTargets, pages, pathsAndDownloads, places, visitLocale } from '../src/lib/visit-labels.ts'
export const dimensions = {
  siteSections: chapterSections,
  stripLabelSuffix: true,
  table: 'events',
  languages: visitLocale.languages,
  pages,
  places,
  targets: new Set([
    ...pathsAndDownloads,
    ...externalTargets,
    'mailto',
    'blob',
    'play',
    '3D scene',
    enLabels.contact.send,
    enLabels.ask.send,
    ...enLabels.ask.chips,
    ...Object.values(enLabels.nav),
    ...Object.values(enLabels.controls).filter((value) => typeof value === 'string'),
    ...anchors.flatMap((id) => ['#' + id, '/#' + id, '/it#' + id, '/en#' + id]),
  ]),
}
