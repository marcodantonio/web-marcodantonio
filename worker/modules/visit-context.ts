import { countryOf, deviceOf, type VisitData } from '../../src/lib/visit-data.ts'

/** One visit lasts for half an hour after the last accepted batch. */
export const visitSessionSeconds = 30 * 60
const retention = 365 * 24 * 60 * 60 * 1000

/** Apply the same retention window and coarse labels to headers and preclassified dimensions. */
export function visitContext(input: Headers | { country: string; device: string }, at = Date.now()) {
  const country = 'get' in input ? (input.get('cf-ipcountry') ?? '') : input.country
  const device = 'get' in input ? deviceOf(input.get('user-agent')) : input.device

  return {
    at,
    expiredBefore: at - retention,
    country: countryOf(country),
    device: ['phone', 'tablet', 'desktop'].includes(device) ? device : 'other',
  }
}

/** Bind only normalized public fields. Older page-based tables derive the click location from page. */
export function visitRows(
  batch: VisitData<string>,
  identity: { visitor: string; visit: string },
  dimensions: Parameters<typeof visitContext>[0],
  location: 'event' | 'page' = 'event'
) {
  const { at, expiredBefore, device, country } = visitContext(dimensions)
  const { page, language, theme, source, events } = batch
  const rows = events.map(({ kind, name, place, seconds }) => [
    at,
    identity.visitor,
    identity.visit,
    kind,
    name,
    ...(location === 'event' ? [place] : []),
    kind === 'view' ? seconds : 0,
    page,
    language,
    theme,
    device,
    country,
    source,
  ])

  return { expiredBefore, rows }
}
