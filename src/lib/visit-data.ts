import { visitSource } from '../../worker/modules/visit-source.ts'
import { isInputChoice, isInputList, isInputNumber, isInputObject, isInputString } from './input-validation.ts'

/** Maximum events per request, including clicks and accumulated views. */
export const maxVisitEvents = 50
/** Maximum length of a page, name or source on the wire. */
export const maxVisitText = 200
/** One day is the upper bound for legacy clients. */
export const maxVisitSeconds = 86_400

/** A view covers at most one clock interval on strict public pages. */
export const visitIntervalSeconds = 15
/** Each event carries only the fields needed for its kind. */
export type VisitWireEvent =
  | { kind: 'open'; name: string }
  | { kind: 'view'; name: string; seconds: number }
  | { kind: 'click'; name: string; place: string }

const eventKinds = ['open', 'view', 'click'] as const satisfies readonly VisitWireEvent['kind'][]
/** Theme values accepted by both public schemas and the shared parser. */
export const visitThemes = ['light', 'dark'] as const

export type VisitEvent = { kind: (typeof eventKinds)[number]; name: string; place: string; seconds: number }
export type VisitData<Language extends string> = {
  page: string
  language: Language
  theme: (typeof visitThemes)[number]
  source: string
  events: VisitEvent[]
}

type Label = (value: string, page: string) => string
type VisitRules<Language extends string> = {
  languages: readonly Language[]
  languageKey: 'language' | 'lang'
  maxPlace?: number
  defaultLight?: boolean
  matchPage?: boolean
  page?: (value: string) => string
  open?: Label
  view?: Label
  click?: Label
  place?: Label
}

type RawVisitEvent = Pick<VisitEvent, 'kind' | 'name'> & Partial<Pick<VisitEvent, 'place' | 'seconds'>>

function isVisitEvent(value: unknown, maxPlace = maxVisitText): value is RawVisitEvent {
  if (!isInputObject(value)) {
    return false
  }

  const { kind, name, place = '', seconds = 0 } = value

  return (
    isInputChoice(kind, eventKinds) &&
    isInputString(name, maxVisitText) &&
    name.length > 0 &&
    isInputString(place, maxPlace) &&
    isInputNumber(seconds, 0, maxVisitSeconds)
  )
}

function isVisitEventList(value: unknown, maxPlace?: number): value is RawVisitEvent[] {
  return isInputList(value, maxVisitEvents, (item) => isVisitEvent(item, maxPlace))
}

/** Keep the original wire shape and give queued events priority over the optional navigation click. */
export function visitEventsForSend(events: readonly RawVisitEvent[], page: string, previousPage?: string) {
  if (!isInputString(page, maxVisitText) || !isVisitEventList(events)) {
    return undefined
  }

  // Avoid serializing incidental properties from a browser event or a site adapter.
  const projected = events.map(({ kind, name, place, seconds }) => {
    if (kind === 'click') {
      return { kind, name, place }
    }

    return kind === 'view' ? { kind, name, seconds } : { kind, name }
  })

  if (events.length < maxVisitEvents && events[0]?.kind === 'open' && previousPage) {
    const click = { kind: 'click', name: page, place: previousPage } as const

    if (isVisitEvent(click)) {
      projected.push(click)
    }
  }

  return projected
}

/** Project only bounded, public fields. A malformed event invalidates the entire batch. */
export function parseVisitData<Language extends string>(
  input: unknown,
  rules: VisitRules<Language>
): VisitData<Language> | undefined {
  if (!isInputObject(input)) {
    return undefined
  }

  const { page: rawPage, source = '', events } = input
  // Prefer the site's wire key even when its value is invalid. Only a missing key permits the alias.
  const alias = rules.languageKey === 'language' ? 'lang' : 'language'
  const language = Object.hasOwn(input, rules.languageKey) ? input[rules.languageKey] : input[alias]
  const theme = rules.defaultLight && input['theme'] !== 'dark' ? 'light' : input['theme']

  if (
    !isInputString(rawPage, maxVisitText) ||
    !language ||
    !isInputChoice(language, rules.languages) ||
    !isInputChoice(theme, visitThemes) ||
    !isInputString(source, maxVisitText) ||
    !isVisitEventList(events, rules.maxPlace)
  ) {
    return undefined
  }

  const page = rules.page?.(rawPage) ?? rawPage
  const parsed: VisitEvent[] = []

  for (const { kind, name, place = '', seconds = 0 } of events) {
    if (rules.matchPage && (kind === 'click' ? place : name) !== page) {
      return undefined
    }

    parsed.push({
      kind,
      name: rules[kind]?.(name, page) ?? name,
      place: rules.place?.(place, page) ?? place,
      seconds: Math.round(seconds),
    })
  }

  return { page, language, theme, source: visitSource(source), events: parsed }
}

/** Only coarse dimensions may accompany a visit. */
export function countryOf(code: string) {
  return /^(?:[A-Z]{2}|T1)?$/u.test(code) ? code : 'other'
}

/** Reduce a user agent to a device category without storing it. */
export function deviceOf(userAgent: string | null): 'phone' | 'tablet' | 'desktop' {
  const agent = userAgent ?? ''

  if (/iPad|Android(?!.*Mobile)/u.test(agent)) {
    return 'tablet'
  }

  return /Mobile|iPhone|Android/u.test(agent) ? 'phone' : 'desktop'
}
