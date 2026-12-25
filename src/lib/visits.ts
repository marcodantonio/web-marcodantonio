import { dictionary, isLang, type Lang } from '../i18n/index.ts'

/** Cookie with the answer of the visitor. The page writes it, and the server refuses every batch without a yes. */
export const CONSENT_COOKIE = 'consent'
/** An answer stays for six months. Then the page asks again. */
export const CONSENT_SECONDS = 180 * 24 * 60 * 60

export type Consent = 'yes' | 'no'
export type VisitEvent = { kind: 'open' | 'view' | 'click'; name: string; place: string; seconds: number }
export type Batch = { page: string; lang: Lang; theme: 'light' | 'dark'; source: string; events: VisitEvent[] }

const KINDS = ['open', 'view', 'click']
const MOST_EVENTS = 50

const isText = (value: unknown, most: number): value is string => typeof value === 'string' && value.length <= most

function readEvent(value: unknown): VisitEvent | null {
  const { kind, name, place = '', seconds = 0 } = (value ?? {}) as Record<string, unknown>

  if (
    !KINDS.includes(kind as string) ||
    !isText(name, 200) ||
    !name ||
    !isText(place, 80) ||
    typeof seconds !== 'number' ||
    !(seconds >= 0 && seconds <= 86400)
  ) {
    return null
  }

  return { kind: kind as VisitEvent['kind'], name, place, seconds: Math.round(seconds) }
}

/** Reads what the page sent. It keeps only the known fields, so nothing else can reach the database. */
export function readBatch(body: string): Batch | null {
  let data: Record<string, unknown>

  try {
    data = JSON.parse(body) ?? {}
  } catch {
    return null
  }

  const { page, lang, theme, source = '', events } = data

  if (
    !isText(page, 200) ||
    !isLang(lang) ||
    !isText(source, 200) ||
    !Array.isArray(events) ||
    !events.length ||
    events.length > MOST_EVENTS
  ) {
    return null
  }

  const read = events.map(readEvent)

  return read.includes(null)
    ? null
    : { page, lang, theme: theme === 'dark' ? 'dark' : 'light', source, events: read as VisitEvent[] }
}

/** Pairs each Italian text with the English one at the same place. */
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
  english ??= pairTexts(dictionary.it, dictionary.en, new Map())

  return english.get(text) ?? text
}

export function deviceOf(userAgent: string | null): 'phone' | 'tablet' | 'desktop' {
  const agent = userAgent ?? ''

  if (/iPad|Android(?!.*Mobile)/.test(agent)) {
    return 'tablet'
  }

  return /Mobile|iPhone|Android/.test(agent) ? 'phone' : 'desktop'
}
