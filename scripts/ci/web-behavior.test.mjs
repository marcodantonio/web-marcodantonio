import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCatalogLoader } from '../../src/i18n/catalog.ts'
import { createLocale } from '../../src/i18n/locale.ts'
import { readChoice } from '../../src/lib/consent-policy.ts'
import { resolveTheme } from '../../src/lib/theme-preference.ts'
import { parseVisitData, visitEventsForSend } from '../../src/lib/visit-data.ts'
import { apiError } from '../../worker/lib/api-error.ts'
import { decideBinding, rateLimitKey } from '../../worker/lib/rate-limit-decision.ts'
import { captures, matches, routeMethod, routeSegments } from '../../worker/lib/route-path.ts'
import { matchesTurnstile, turnstileHostname } from '../../worker/lib/turnstile-verification.ts'
import { submitMail } from '../../worker/modules/mail-contract.ts'

test('language negotiation and concurrent page loads keep independent dictionaries', async () => {
  const locale = createLocale(['it', 'en'], 'it')
  const calls = []
  const load = createCatalogLoader({
    it: async () => {
      calls.push('it')

      return { title: 'Pagina' }
    },
    en: async () => {
      calls.push('en')

      return { title: 'Page' }
    },
  })
  const client = locale.detect('it;q=0, en-GB')
  const [first, second, repeat] = await Promise.all([load(client), load(locale.resolve('unknown')), load(client)])
  assert.equal(first.translation.title, 'Page')
  assert.equal(second.translation.title, 'Pagina')
  assert.deepEqual(repeat, first)
  assert.deepEqual(calls.sort(), ['en', 'it'])
})

test('anonymous visits respect consent, theme, the batch limit and the public wire format', () => {
  assert.equal(readChoice('consent=yes; consent=no'), undefined)
  assert.equal(readChoice('consent=yes'), 'yes')
  const theme = resolveTheme('system', true)
  const click = { kind: 'click', name: 'more', place: 'home', internal: 'private' }
  const events = visitEventsForSend([click], 'home')
  assert.deepEqual(events, [{ kind: 'click', name: 'more', place: 'home' }])
  const rules = { languages: ['it', 'en'], languageKey: 'lang', matchPage: true }
  const batch = { lang: 'en', page: 'home', theme, events }
  const parsed = parseVisitData(batch, rules)
  assert.equal(parsed?.theme, 'dark')
  assert.equal(parsed?.language, 'en')
  assert.equal(parseVisitData({ ...batch, page: 'other' }, rules), undefined)
  assert.equal(visitEventsForSend(Array(50).fill(click), 'home').length, 50)
  assert.equal(visitEventsForSend(Array(51).fill(click), 'home'), undefined)
})

test('route parameters decode once and HEAD respects explicit handlers', () => {
  const pattern = routeSegments('/api/:id')
  const path = routeSegments('/api/a%2Fb')
  assert.ok(matches(pattern, path))
  assert.equal(captures(pattern, path).get('id'), 'a/b')
  assert.equal(matches(pattern, routeSegments('/api/a/b')), false)
  assert.equal(
    routeMethod('HEAD', () => true),
    'HEAD'
  )
  assert.equal(
    routeMethod('HEAD', () => false),
    'GET'
  )
})

test('quota denial and a service outage have distinct outcomes and retry semantics', async () => {
  const key = rateLimitKey('  ', 'public')
  const calls = []
  const denied = await decideBinding(
    {
      async limit(input) {
        calls.push(input)

        return { success: false }
      },
    },
    key
  )
  assert.deepEqual(calls, [{ key: 'public:anonymous' }])
  assert.deepEqual(denied, { allowed: false, status: 429, retryAfterSeconds: 60 })
  assert.deepEqual(apiError(denied.status, { code: 'LIMIT' }, { retryAfterSeconds: denied.retryAfterSeconds }), {
    status: 429,
    error: { code: 'LIMIT', details: { retryAfterSeconds: 60 } },
  })
  const outage = await decideBinding(
    {
      limit: async () => {
        throw new Error('offline')
      },
    },
    key
  )
  assert.deepEqual(outage, { allowed: false, status: 503 })
})

test('Turnstile binds both the selected site and the operation', () => {
  const hostname = turnstileHostname('https://site.example/')
  const proof = { success: true, hostname: 'site.example', action: 'contact' }
  assert.equal(matchesTurnstile(proof, hostname, 'contact'), true)
  assert.equal(matchesTurnstile(proof, hostname, 'login'), false)
  assert.equal(matchesTurnstile(proof, 'other.example', 'contact'), false)
})

test('email capture, delivery without a receipt and provider acceptance stay distinct', async () => {
  const mail = { subject: 'Demo' }
  const inbox = []
  const local = await submitMail(mail, { mode: 'local', capture: (item) => inbox.push(item) })
  assert.deepEqual(inbox, [mail])
  assert.deepEqual(local, { status: 'simulated' })
  const deliver = (messageId) => submitMail(mail, { mode: 'cloudflare', send: async () => ({ messageId }) })
  assert.deepEqual(await deliver('  '), { status: 'uncertain' })
  assert.deepEqual(await deliver('receipt'), { status: 'accepted', messageId: 'receipt' })
})
