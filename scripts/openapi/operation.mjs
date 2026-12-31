import { GAMES, NAME, SHOWN } from '../../src/features/explore/lib/scores.ts'
import { consent, Health, Readiness, json, jsonText, origin, reference, retryAfter, VisitBatch } from './schemas.mjs'

const text = { type: 'string', minLength: 1 }
const proof = {
  ...text,
  maxLength: 2048,
  writeOnly: true,
  description: 'Turnstile proof for this action and hostname.',
}

const initials = {
  type: 'string',
  pattern: NAME.source,
  description: 'Three initials subject to the server word filter.',
}

const game = { type: 'string', enum: Object.keys(GAMES) }
const empty = { type: 'object', additionalProperties: false }

function record(properties, required = Object.keys(properties)) {
  return { type: 'object', properties, required }
}

const Question = record(
  {
    question: { ...text, maxLength: 500 },
    lang: { type: 'string', enum: ['it', 'en'], default: 'it' },
    turnstileToken: proof,
  },
  ['question', 'turnstileToken']
)
const Answer = record({
  answer: text,
  provider: { type: 'string', const: 'workers-ai' },
  model: text,
  sources: { type: 'array', items: text },
})
const Contact = record({
  submissionId: { ...text, format: 'uuid', description: 'Reuse this ID only for the same draft until acknowledged.' },
  senderEmail: { ...text, format: 'email', maxLength: 500 },
  message: { ...text, maxLength: 5000 },
  'cf-turnstile-response': proof,
})
const ScoreInput = {
  oneOf: Object.entries(GAMES).map(([name, { least, most }]) =>
    record({
      game: { type: 'string', const: name },
      name: initials,
      value: { type: 'integer', minimum: least, maximum: most },
    })
  ),
}

const Scores = record({
  scores: { type: 'array', maxItems: SHOWN, items: record({ name: initials, value: { type: 'integer' } }) },
})

/** Schema and authentication definitions for local consumers. */
export const components = { schemas: { Health, Readiness, Question, Answer, Contact, ScoreInput, Scores, VisitBatch } }

function errorContent(code) {
  return json(record({ code, message: text }))
}

function error(code) {
  return { description: code, content: errorContent({ type: 'string', const: code }) }
}

const quota = {
  429: { ...error('rate_limited'), headers: retryAfter },
  500: error('internal_error'),
  503: error('service_unavailable'),
}

const refused = { description: 'Origin check failed' }
const noContent = { description: 'Completed without a response body' }

function body(name) {
  return { required: true, content: json(reference(name)) }
}

function result(name, description) {
  return { description, content: json(reference(name)) }
}

function route(method, path, summary, operation) {
  return { method, path, operation: { summary, security: [], ...operation } }
}

function cv(language) {
  return route('get', '/cv/' + language, 'Download the CV in ' + language, {
    responses: {
      ...quota,
      200: {
        description: 'PDF attachment',
        headers: { 'Content-Disposition': { schema: { type: 'string' } } },
        content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
      },
      302: {
        description: 'Redirect to the bundled copy if upstream is unavailable',
        headers: {
          Location: { required: true, schema: { type: 'string', const: '/MarcoDAntonioCV.pdf' } },
        },
      },
    },
  })
}

/** Documented operations compared with the independent Worker index. */
export const operations = [
  route('get', '/api/health', 'Check Worker availability', {
    responses: { 200: result('Health', 'Worker time and status') },
  }),
  route('get', '/api/health/ready', 'Check the Worker and its storage', {
    responses: {
      ...quota,
      200: result('Readiness', 'Every dependency answers'),
      503: result('Readiness', 'A dependency does not answer'),
    },
  }),
  route('post', '/api/personai', 'Ask a question about Marco', {
    parameters: [origin],
    'x-turnstile-action': 'personai',
    requestBody: { ...body('Question'), description: 'JSON up to 32 KiB.' },
    responses: {
      ...quota,
      200: result('Answer', 'Answer with knowledge sources'),
      400: error('validation_error'),
      403: {
        description: 'Refused',
        content: errorContent({ type: 'string', enum: ['wrong_origin', 'invalid_turnstile'] }),
      },
      500: error('internal_error'),
    },
  }),
  route('post', '/api/contact', 'Send a contact message', {
    parameters: [origin],
    'x-turnstile-action': 'contact',
    requestBody: {
      required: true,
      content: {
        'multipart/form-data': { schema: reference('Contact') },
        'application/x-www-form-urlencoded': { schema: reference('Contact') },
      },
    },
    responses: {
      ...quota,
      200: { description: 'Message accepted', content: json(empty) },
      400: error('validation_error'),
      403: {
        description: 'Refused',
        content: errorContent({ type: 'string', enum: ['wrong_origin', 'invalid_turnstile'] }),
      },
      502: {
        description: 'Rejected or unconfirmed delivery. Never retry an uncertain delivery with a new ID.',
        content: errorContent({ type: 'string', enum: ['internal_error', 'delivery_unconfirmed'] }),
      },
    },
  }),
  route('get', '/api/scores', 'Read the best scores for one game', {
    parameters: [{ in: 'query', name: 'game', required: true, schema: game }],
    responses: { ...quota, 200: result('Scores', 'Best results first'), 400: error('validation_error') },
  }),
  route('post', '/api/scores', 'Submit a game result', {
    parameters: [origin],
    requestBody: { required: true, content: jsonText('ScoreInput') },
    responses: { ...quota, 204: noContent, 400: error('validation_error'), 403: error('wrong_origin') },
  }),
  route('post', '/api/visits', 'Record a batch after consent', {
    parameters: [origin, consent],
    requestBody: body('VisitBatch'),
    responses: {
      ...quota,
      204: noContent,
      400: error('validation_error'),
      403: {
        description: 'Origin or consent check failed',
        content: errorContent({ type: 'string', enum: ['wrong_origin', 'no_consent'] }),
      },
      413: error('payload_too_large'),
    },
  }),
  route('delete', '/api/visits', 'Remove visit history and expire visitor cookies', {
    parameters: [origin, { in: 'cookie', name: 'visitor', schema: text }],
    responses: { ...quota, 204: noContent, 403: error('wrong_origin') },
  }),
  route('get', '/api/crowd', 'Upgrade to the shared map WebSocket', {
    parameters: [
      origin,
      { in: 'header', name: 'Upgrade', required: true, schema: { type: 'string', const: 'websocket' } },
    ],
    responses: {
      ...quota,
      101: { description: 'Switching protocols' },
      403: refused,
      426: { description: 'WebSocket upgrade required' },
    },
  }),
  cv('en'),
  cv('it'),
]
