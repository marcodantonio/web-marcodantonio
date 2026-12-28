import { visitSource } from '../../worker/modules/visit-source.ts'
import { readChoice } from './consent-policy.ts'
import { markVisitRemoval, visitCookies, visitRemovalPending } from './consent-state.ts'
import {
  maxVisitEvents,
  maxVisitText,
  visitEventsForSend,
  visitIntervalSeconds,
  type VisitWireEvent,
} from './visit-data.ts'

const idleAfter = 60_000

type VisitBatch = { source: string; events: readonly VisitWireEvent[]; keepalive: true }

type VisitTracking = {
  openingName?: () => string
  sourceNow: () => string
  placeNow: () => string
  nameOf: (target: Element) => string | null | undefined
  send: (batch: VisitBatch) => Promise<unknown>
  onConsentLost?: (() => void) | undefined
}

const hasConsent = () => readChoice(visitCookies()) === 'yes'
let revocations = 0

type Removal = () => Promise<Response>
let pending: Promise<unknown> | undefined
let failedRemoval: Removal | undefined

// The browser applies Set-Cookie before fetch resolves. Order both methods across tabs
// where Web Locks are available, and within this page everywhere else.
async function withVisitLock<T>(run: () => Promise<T>) {
  let started = false

  try {
    const locks = window.navigator?.locks

    if (locks) {
      return await locks.request('visit-cookies', () => {
        started = true

        return run()
      })
    }
  } catch {
    // Fall back only if access was denied. Never replay a failed request.
    if (started) {
      return undefined
    }
  }

  const next = (pending ? pending.then(run) : run()).catch(() => undefined)
  pending = next

  return next.finally(() => {
    if (pending === next) {
      pending = undefined
    }
  })
}

async function removeCookies(remove: Removal) {
  const version = revocations
  failedRemoval = remove
  const response = await remove()

  if (response.ok && version === revocations) {
    markVisitRemoval(false)
    failedRemoval = undefined
  }

  return response
}

/** Clear the visitor only after earlier requests have finished setting their cookies. */
export function revokeVisits(remove: Removal) {
  // Invalidate queued work immediately, even after pagehide followed by another opt-in.
  revocations++
  markVisitRemoval(true)

  return withVisitLock(() => removeCookies(remove))
}

/** One clock per visit. Stopping it discards everything that has not been sent. */
export function startVisitTracking({ send, ...clock }: VisitTracking): () => void {
  return runClock(clock, (batch) => () => send(batch))
}

function runClock(
  { openingName, sourceNow, placeNow, nameOf, onConsentLost }: Omit<VisitTracking, 'send'>,
  prepare: (batch: VisitBatch) => (() => Promise<unknown>) | undefined,
  restore?: Removal
): () => void {
  const startedAfter = revocations
  const allowed = () => startedAfter === revocations && hasConsent()

  if (!hasConsent()) {
    return () => undefined
  }

  const listeners = new AbortController()
  const { signal } = listeners
  const source = sourceNow()
  const seen = new Map<string, number>()
  let events: VisitWireEvent[] = [{ kind: 'open', name: openingName?.() ?? 'other' }]
  let lastSign = Date.now()
  let ticks = 0
  let leaving = false

  function stop() {
    clearInterval(clock)
    listeners.abort()
    seen.clear()
    events = []
  }

  // Another tab can revoke consent before this page runs its cleanup.
  function active() {
    if (!allowed()) {
      stop()
      onConsentLost?.()
    }

    return !signal.aborted
  }

  function canDispatch() {
    // A final flush can outlive its clock, but cannot restart observers on a disposed page.
    return signal.aborted ? leaving && allowed() : active()
  }

  function flush() {
    if (!active() || (!events.length && !seen.size)) {
      return
    }

    const collected = events
    events = []

    for (const [name, seconds] of seen) {
      collected.push({ kind: 'view', name, seconds })
    }

    seen.clear()

    for (let offset = 0; offset < collected.length; offset += maxVisitEvents) {
      enqueue(collected.slice(offset, offset + maxVisitEvents))
    }
  }

  function enqueue(batch: VisitWireEvent[]) {
    const dispatch = prepare({ source, events: batch, keepalive: true })

    if (!dispatch) {
      return
    }

    void withVisitLock(async () => {
      if (!canDispatch()) {
        return
      }

      // Only a new visit may retry an unsuccessful deletion. Never reuse stale identifiers.
      if (failedRemoval || visitRemovalPending()) {
        const remove = failedRemoval ?? restore

        if (!remove || batch[0]?.kind !== 'open' || !(await removeCookies(remove)).ok || signal.aborted || !active()) {
          return
        }
      }

      return dispatch()
    })
  }

  const clock = setInterval(() => {
    if (!active()) {
      return
    }

    if (!document.hidden && Date.now() - lastSign < idleAfter) {
      const place = placeNow()

      if (place) {
        seen.set(place, (seen.get(place) ?? 0) + 1)
      }
    }

    if (++ticks % visitIntervalSeconds === 0) {
      flush()
    }
  }, 1000)

  function wake() {
    lastSign = Date.now()
  }

  for (const sign of ['scroll', 'pointermove', 'pointerdown', 'keydown']) {
    window.addEventListener(sign, wake, { passive: true, signal })
  }

  // Capture before the page can remove the clicked control.
  document.addEventListener(
    'click',
    ({ target }) => {
      if (!active() || events.length === maxVisitEvents || !(target instanceof Element)) {
        return
      }

      const name = nameOf(target)

      if (name) {
        events.push({ kind: 'click', name: name.slice(0, maxVisitText), place: placeNow() })
      }
    },
    { capture: true, signal }
  )
  document.addEventListener('visibilitychange', () => document.hidden && flush(), { signal })
  window.addEventListener(
    'pagehide',
    (event) => {
      flush()

      if (!event.persisted) {
        leaving = true
        stop()
      }
    },
    { signal }
  )
  flush()

  return stop
}

type VisitRequest = (url: string, options: RequestInit) => Promise<Response>
type SiteVisits = Pick<VisitTracking, 'placeNow' | 'nameOf' | 'onConsentLost'> & {
  request: VisitRequest
  page: () => string
  languageKey: 'language' | 'lang'
  languages?: readonly string[]
  language: () => string
  theme: () => 'dark' | 'light'
  canSend?: () => boolean
  previousPage?: () => string | undefined
  onDispatch?: (events: readonly VisitWireEvent[]) => void
}

const endpoint = '/api/visits'
const options = { keepalive: true, referrerPolicy: 'origin' } as const

function sourceNow() {
  const { hostname, search } = window.location
  const campaign = new URLSearchParams(search).get('utm_source')

  if (campaign) {
    return visitSource(campaign)
  }

  const referrer = document.referrer

  if (!referrer) {
    return ''
  }

  try {
    const from = new URL(referrer).hostname

    return from === hostname ? '' : visitSource(from)
  } catch {
    return 'other'
  }
}

/** Capture public dimensions together, then recheck permission and route at dispatch. */
export function startSiteVisits(site: SiteVisits) {
  const eligible = () => !site.canSend || site.canSend()
  const clock = {
    openingName: site.page,
    sourceNow: () => (eligible() ? sourceNow() : ''),
    placeNow: () => (eligible() ? site.placeNow() : ''),
    nameOf: (target: Element) => (eligible() ? site.nameOf(target) : undefined),
    onConsentLost: site.onConsentLost,
  }

  return runClock(
    clock,
    ({ source, events }) => {
      if (!eligible()) {
        return
      }

      const language = site.language()

      if (site.languages && !site.languages.includes(language)) {
        return
      }

      const first = events[0]
      const opening = first?.kind === 'open'
      const page = opening ? first.name : site.page()
      const batch = visitEventsForSend(events, page, opening ? site.previousPage?.() : undefined)

      if (!batch) {
        return
      }

      const body = JSON.stringify({ page, [site.languageKey]: language, theme: site.theme(), source, events: batch })

      return async () => {
        if (!eligible()) {
          return
        }

        site.onDispatch?.(events)

        return site.request(endpoint, { ...options, method: 'POST', body })
      }
    },
    () => site.request(endpoint, { ...options, method: 'DELETE' })
  )
}

/** Order deletion with every send, including requests still setting their cookies. */
export function forgetSiteVisits(request: VisitRequest) {
  return revokeVisits(() => request(endpoint, { ...options, method: 'DELETE' }))
}

/** Bind both methods to the same site transport and language contract. */
export function createVisitClient(
  request: VisitRequest,
  { languageKey, languages }: { languageKey: SiteVisits['languageKey']; languages: readonly string[] }
) {
  return {
    start(site: Omit<SiteVisits, 'request' | 'languageKey' | 'languages'>) {
      return startSiteVisits({ ...site, request, languageKey, languages })
    },
    forget: () => forgetSiteVisits(request),
  }
}
