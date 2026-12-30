import { visitSource } from '../../worker/modules/visit-source.ts'
import { isInputChoice, isInputList, isInputNumber, isInputObject, isInputString } from './input-validation.ts'

/** Maximum events per request, including clicks and accumulated views. */
export const maxVisitEvents = 50
/** Maximum length of a page, name or source on the wire. */
export const maxVisitText = 200
/** Bound the elapsed time reported by each view. */
export const maxVisitSeconds = 15

/** A view covers at most one clock interval on strict public pages. */
export const visitIntervalSeconds = maxVisitSeconds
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
  maxPlace?: number
  pages?: readonly string[]
  clickTargets?: readonly string[]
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

/** Send only events observed on this page. */
export function visitEventsForSend(events: readonly RawVisitEvent[], page: string) {
  if (!isInputString(page, maxVisitText) || !isVisitEventList(events)) {
    return undefined
  }

  if (
    events.some(
      ({ kind, seconds, place }) =>
        (kind === 'view' && (seconds === undefined || Math.round(seconds) < 1)) ||
        (kind === 'click' && place === undefined)
    )
  )
    return undefined

  // Avoid serializing incidental properties from a browser event or a site adapter.
  return events.map(({ kind, name, place, seconds }) => {
    if (kind === 'click') {
      return { kind, name, place }
    }

    return kind === 'view' ? { kind, name, seconds: Math.round(seconds!) } : { kind, name }
  })
}

/** Project only bounded, public fields. A malformed event invalidates the entire batch. */
export function parseVisitData<Language extends string>(
  input: unknown,
  rules: VisitRules<Language>
): VisitData<Language> | undefined {
  if (!isInputObject(input)) {
    return undefined
  }

  const { page: rawPage, source, events, language, theme } = input
  if (Object.keys(input).some((key) => !['page', 'language', 'theme', 'source', 'events'].includes(key)))
    return undefined

  if (
    !isInputString(rawPage, maxVisitText) ||
    !rawPage ||
    (rules.pages && !rules.pages.includes(rawPage)) ||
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

  for (const event of events) {
    const { kind, name, place = '', seconds = 0 } = event
    if (Object.keys(event).length !== (kind === 'open' ? 2 : 3)) return undefined
    if (kind === 'view' && (!Number.isInteger(seconds) || seconds < 1)) return undefined
    if (kind === 'click') {
      if (!Object.hasOwn(event, 'place') || (rules.pages && !rules.pages.includes(place))) return undefined
      if (rules.clickTargets && !rules.clickTargets.includes(name)) return undefined
    } else if (rules.pages && !rules.pages.includes(name)) return undefined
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
