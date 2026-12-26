import { type Choice, CONSENT_COOKIE, CONSENT_SECONDS, readChoice } from './consent-policy'

/** The question waits for the first paint. An answer lasts 180 days. */
export const CONSENT_DELAY_MS = 1200
export type { Choice }

/** The footer can revoke a saved yes before the page has read it into memory. */
export function changeChoice(cookies: string, current: Choice | undefined, next: Choice) {
  return {
    cookie: `${CONSENT_COOKIE}=${next}; Path=/; Max-Age=${CONSENT_SECONDS}; SameSite=Lax`,
    revoke: next === 'no' && (current === 'yes' || readChoice(cookies) === 'yes'),
  }
}

/** Keep one tracker per page, including when another tab changes the consent cookie. */
export function watchVisitConsent(
  start: (onLost: () => void) => () => void,
  forget: () => Promise<unknown>,
  changed: (choice: Choice | undefined) => void
) {
  let listeners: AbortController | undefined
  let current: Choice | undefined
  let stop: (() => void) | undefined
  let refused = false

  function refresh() {
    // Defer observation until the first read or an early answer from the footer.
    if (!listeners) {
      listeners = new AbortController()
      const { signal } = listeners
      window.addEventListener('focus', refresh, { signal })
      window.addEventListener('pageshow', refresh, { signal })
      document.addEventListener('visibilitychange', refresh, { signal })
      window.cookieStore?.addEventListener('change', refresh, { signal })
    }

    const saved = readChoice(document.cookie)
    // An ignored cookie write must not restart visits after an explicit refusal.
    refused = refused && saved === 'yes'
    const choice = refused ? 'no' : saved

    if (current !== choice) {
      current = choice
      stop?.()
      stop = choice === 'yes' ? start(refresh) : undefined
      changed(choice)
    }

    return choice
  }

  return {
    refresh,
    choose(next: Choice) {
      const { cookie, revoke } = changeChoice(document.cookie, current, next)
      refused = next === 'no'
      document.cookie = cookie
      refresh()

      if (revoke) {
        void forget()
      }
    },
    dispose() {
      listeners?.abort()
      listeners = undefined
      stop?.()
      stop = undefined
      current = undefined
    },
  }
}
