import { readChoice } from './consent-policy'

const sendEvery = 15
const idleAfter = 60_000
const maxEvents = 50

type VisitEvent =
  | { kind: 'open'; name: string }
  | { kind: 'view'; name: string; seconds: number }
  | { kind: 'click'; name: string; place: string }

type VisitTracking = {
  sourceNow: () => string
  placeNow: () => string
  nameOf: (target: Element) => string | null | undefined
  send: (batch: { source: string; events: readonly VisitEvent[]; keepalive: true }) => Promise<unknown>
  onConsentLost?: (() => void) | undefined
}

const hasConsent = () => readChoice(document.cookie) === 'yes'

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
  failedRemoval = remove
  const response = await remove()

  if (response.ok) {
    failedRemoval = undefined
  }

  return response
}

/** Clear the visitor only after earlier requests have finished setting their cookies. */
export function revokeVisits(remove: Removal) {
  return withVisitLock(() => removeCookies(remove))
}

/** One clock per visit. Stopping it discards everything that has not been sent. */
export function startVisitTracking({ sourceNow, placeNow, nameOf, send, onConsentLost }: VisitTracking): () => void {
  if (!hasConsent()) {
    return () => undefined
  }

  const listeners = new AbortController()
  const { signal } = listeners
  const source = sourceNow()
  const seen = new Map<string, number>()
  let events: VisitEvent[] = [{ kind: 'open', name: window.location.pathname }]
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
    if (!hasConsent()) {
      stop()
      onConsentLost?.()
    }

    return !signal.aborted
  }

  function flush() {
    if (!active() || (!events.length && !seen.size)) {
      return
    }

    for (const [name, seconds] of seen) {
      if (events.length === maxEvents) {
        break
      }

      events.push({ kind: 'view', name, seconds })
    }

    seen.clear()
    const batch = events
    events = []

    void withVisitLock(async () => {
      if (!hasConsent() || (signal.aborted && !leaving)) {
        return
      }

      // Only a new visit may retry an unsuccessful deletion. Never reuse stale identifiers.
      if (failedRemoval) {
        if (batch[0]?.kind !== 'open' || !(await removeCookies(failedRemoval)).ok || !hasConsent() || signal.aborted) {
          return
        }
      }

      return send({ source, events: batch, keepalive: true })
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

    if (++ticks % sendEvery === 0) {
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
      if (!active() || events.length === maxEvents || !(target instanceof Element)) {
        return
      }

      const name = nameOf(target)

      if (name) {
        events.push({ kind: 'click', name: name.slice(0, 200), place: placeNow() })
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
