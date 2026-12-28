import { clickPlace, clickTarget, visitPage, visitView } from '../../worker/modules/visit-click.ts'
import { enLabels, itLabels } from '../i18n/control-labels.ts'
import type { Lang } from '../i18n/locales.ts'
import { parseVisitData, type VisitData } from './visit-data.ts'
import { visitLocale } from './visit-labels.ts'

export { deviceOf, type VisitEvent } from './visit-data.ts'

export type Batch = Omit<VisitData<Lang>, 'language'> & { lang: Lang }

/** Retain the portfolio wire format and normalize labels before they reach storage. */
export function readBatch(body: string): Batch | null {
  let input: unknown

  try {
    input = JSON.parse(body)
  } catch {
    return null
  }

  const batch = parseVisitData(input, {
    ...visitLocale,
    defaultLight: true,
    maxPlace: 80,
    page: visitPage,
    open: visitPage,
    view: visitView,
    click: clickTarget,
    place: clickPlace,
  })

  if (!batch) {
    return null
  }

  const { language, ...fields } = batch

  return { ...fields, lang: language }
}

/** Match only controls, without fetching a second page catalog on the first click. */
function pairTexts(from: unknown, to: unknown, pairs: Map<string, string>) {
  if (typeof from === 'string') {
    pairs.set(from, to as string)
  } else {
    Object.entries(from as object).forEach(([key, value]) =>
      pairTexts(value, (to as Record<string, unknown>)[key], pairs)
    )
  }

  return pairs
}

let english: Map<string, string> | undefined

/** The English name of a control, so a button counts once and not once for each language. */
export function stableName(text: string): string {
  english ??= pairTexts(itLabels, enLabels, new Map())

  return english.get(text) ?? text
}
