import { anchors, externalTargets, pages, pathsAndDownloads, places, visitLocale } from '../src/lib/visit-labels.ts'

/** The historical table, grouping columns and public labels for this site. */
export const dimensions = {
  table: 'events',
  language: visitLocale.languageKey,
  languages: visitLocale.languages,
  stripLabelSuffix: true,
  allowButtonText: true,
  pages,
  places,
  anchors,
  homes: ['/', '/en'],
  targets: pathsAndDownloads,
  externalTargets,
}
