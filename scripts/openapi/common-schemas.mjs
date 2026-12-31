import { CONSENT_COOKIE } from '../../src/lib/consent-policy.ts'
import { maxVisitEvents, maxVisitSeconds, maxVisitText } from '../../src/lib/visit-data.ts'

/** Require an affirmative consent cookie only when recording visits. */
export const consent = { in: 'cookie', name: CONSENT_COOKIE, required: true, schema: { type: 'string', const: 'yes' } }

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

export const text = { type: 'string', maxLength: maxVisitText }

/** Worker status and ISO timestamp. */
export const Health = {
  type: 'object',
  required: ['ok', 'timestamp'],
  additionalProperties: false,
  properties: { ok: { type: 'boolean' }, timestamp: { type: 'string', format: 'date-time' } },
}

/** Worker status with the result of each dependency. */
export const Readiness = {
  type: 'object',
  required: ['ok', 'timestamp', 'checks'],
  additionalProperties: false,
  properties: {
    ...Health.properties,
    checks: { type: 'object', additionalProperties: { type: 'boolean' } },
  },
}

// Keep the event wire shape independent from each site's page and locale requirements.
export function visitEvents(placeLength = maxVisitText) {
  return {
    type: 'array',
    minItems: 1,
    maxItems: maxVisitEvents,
    items: {
      oneOf: ['open', 'view', 'click'].map((kind) => {
        const properties = {
          kind: { type: 'string', enum: [kind] },
          name: { ...text, minLength: 1 },
          ...(kind === 'view' ? { seconds: { type: 'integer', minimum: 1, maximum: maxVisitSeconds } } : {}),
          ...(kind === 'click' ? { place: { ...text, maxLength: placeLength } } : {}),
        }
        return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties }
      }),
    },
  }
}
