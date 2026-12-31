import { text, visitEvents } from './common-schemas.mjs'

export { consent, Health, Readiness, json, jsonText, reference, retryAfter } from './common-schemas.mjs'

/** Browser origin header accepted by the Worker. */
export const origin = {
  in: 'header',
  name: 'Origin',
  required: false,
  schema: { type: 'string', format: 'uri' },
  description: 'Trusted browser origin. A matching Referer is accepted when Origin is absent.',
}

/** Bounded event batch in the site wire format. */
export const VisitBatch = {
  type: 'object',
  required: ['page', 'language', 'theme', 'source', 'events'],
  additionalProperties: false,
  properties: {
    page: text,
    source: text,
    language: { type: 'string', enum: ['it', 'en'] },
    theme: { type: 'string', enum: ['light', 'dark'] },
    events: visitEvents(80),
  },
}
