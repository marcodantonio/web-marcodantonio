import { enLabels, itLabels } from '../i18n/control-labels.ts'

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
