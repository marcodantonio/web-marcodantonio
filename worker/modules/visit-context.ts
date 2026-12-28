import { countryOf, deviceOf } from '../../src/lib/visit-data.ts'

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
