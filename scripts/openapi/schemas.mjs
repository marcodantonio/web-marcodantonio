import { CONSENT_COOKIE } from '../../src/lib/consent-policy.ts'
import { maxVisitEvents, maxVisitSeconds, maxVisitText } from '../../src/lib/visit-data.ts'

/** Require an affirmative consent cookie only when recording visits. */
export const consent = { in: 'cookie', name: CONSENT_COOKIE, required: true, schema: { type: 'string', const: 'yes' } }

/** Browser origin header accepted by the Worker. */
export const origin = {
  in: 'header',
  name: 'Origin',
  required: false,
  schema: { type: 'string', format: 'uri' },
  description: 'Trusted browser origin. A matching Referer is accepted when Origin is absent.',
}

/** Retry interval supplied by the rate limiter. */
export const retryAfter = {
  'Retry-After': { description: 'Seconds until retry', schema: { type: 'integer', minimum: 1 } },
}

/** Local component pointer for a named schema. */
export const reference = (name) => ({ $ref: '#/components/schemas/' + name })

/** Describe a JSON representation using the supplied schema. */
export const json = (schema) => ({ 'application/json': { schema } })

/** A fetch with a string body and no explicit Content-Type sends JSON text as text/plain. */
export function jsonText(name) {
  const schema = reference(name)

  return {
    ...json(schema),
    'text/plain': { schema: { type: 'string', contentMediaType: 'application/json', contentSchema: schema } },
  }
}

const text = { type: 'string', maxLength: maxVisitText }

/** Worker status and ISO timestamp. */
export const Health = {
  type: 'object',
  required: ['ok', 'timestamp'],
  additionalProperties: false,
  properties: { ok: { type: 'boolean' }, timestamp: { type: 'string', format: 'date-time' } },
}

/** Bounded event batch in the site wire format. */
export const VisitBatch = {
  type: 'object',
  required: ['page', 'events'],
  anyOf: [{ required: ['language'] }, { required: ['lang'] }],
  properties: {
    page: text,
    source: text,
    language: { type: 'string', enum: ['it', 'en'] },
    lang: { type: 'string', enum: ['it', 'en'], deprecated: true },
    theme: { type: 'string', enum: ['light', 'dark'], default: 'light' },
    events: {
      type: 'array',
      minItems: 1,
      maxItems: maxVisitEvents,
      items: {
        type: 'object',
        required: ['kind', 'name'],
        properties: {
          kind: { type: 'string', enum: ['open', 'view', 'click'] },
          name: { ...text, minLength: 1 },
          place: { ...text, maxLength: 80 },
          seconds: { type: 'number', minimum: 0, maximum: maxVisitSeconds },
        },
      },
    },
  },
}
