import { type Choice, CONSENT_COOKIE, CONSENT_SECONDS, readChoice } from './consent-policy.ts'

/** The question waits for the first paint. An answer lasts 180 days. */
export const CONSENT_DELAY_MS = 1200
export type { Choice }

const removalKey = 'visit-removal-pending'

/** Persist only the pending operation, never a visitor or page identifier. */
export function markVisitRemoval(pending: boolean) {
  try {
    if (pending) {
      window.localStorage.setItem(removalKey, '1')
    } else {
      window.localStorage.removeItem(removalKey)
    }
  } catch {
    // The tracker still retains the deletion in memory when storage is disabled.
  }
}

/** Restore an unfinished deletion before the next visit starts. */
export function visitRemovalPending() {
  try {
    return window.localStorage.getItem(removalKey) === '1'
  } catch {
    return false
  }
}

/** A blocked cookie store gives no permission to collect visits. */
export function visitCookies(): string {
  try {
    return document.cookie
  } catch {
    return ''
  }
}

/** The footer can revoke a saved yes before the page has read it into memory. */
export function changeChoice(cookies: string, current: Choice | undefined, next: Choice) {
  return {
    cookie: `${CONSENT_COOKIE}=${next}; Path=/; Max-Age=${CONSENT_SECONDS}; SameSite=Lax`,
    revoke: next === 'no' && (current === 'yes' || readChoice(cookies) === 'yes'),
  }
}

/** Only explicit answers may write a cookie. Dismissal and retry are separate actions. */
export function submitConsent(watcher: { choose(choice: Choice): void }, value: string | undefined) {
  if (value !== 'yes' && value !== 'no') {
    return false
  }

  watcher.choose(value)

  return true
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
  let refusal: 'local' | 'revoked' | undefined
  let recovering = false
  let promptTimer: ReturnType<typeof setTimeout> | undefined

  function cancelPrompt() {
    clearTimeout(promptTimer)
    promptTimer = undefined
  }

  let explicitRemoval = false

  function refresh() {
    // Defer observation until the first read or an early answer from the footer.
    if (!listeners) {
      listeners = new AbortController()
      const { signal } = listeners
      window.addEventListener('focus', refresh, { signal })
      window.addEventListener('online', refresh, { signal })
      window.addEventListener('pageshow', refresh, { signal })
      document.addEventListener('visibilitychange', refresh, { signal })

      try {
        window.cookieStore?.addEventListener('change', refresh, { signal })
      } catch {
        // Focus, visibility and page restoration still trigger a fresh cookie read.
      }
    }

    const saved = readChoice(visitCookies())
    // An ignored cookie write must not restart visits after an explicit refusal.
    if (saved === 'no') {
      refusal = undefined
    }

    const choice = refusal && saved === 'yes' ? 'no' : saved

    if (current !== choice) {
      current = choice
      stop?.()
      const { signal } = listeners
      const onLost = () => {
        if (!signal.aborted) {
          refresh()
        }
      }

      stop = choice === 'yes' ? start(onLost) : undefined
      changed(choice)
    }

    if (choice !== 'yes' && (explicitRemoval || (!recovering && visitRemovalPending()))) {
      explicitRemoval = false
      recovering = true
      void Promise.resolve(forget()).finally(() => {
        recovering = false
      })
    }

    return choice
  }

  return {
    refresh,
    cancelPrompt,
    // Restore a saved choice immediately when the document is ready.
    ask(show: () => void, delay?: number) {
      cancelPrompt()

      if (refresh()) {
        return
      }

      promptTimer = setTimeout(() => {
        if (!refresh()) {
          show()
        }
      }, delay ?? CONSENT_DELAY_MS)
    },
    choose(next: Choice) {
      cancelPrompt()
      const { cookie, revoke } = changeChoice(visitCookies(), current, next)

      // A blocked cookie write can expose the same yes across repeated refusals.
      if (next === 'yes') {
        refusal = undefined
      } else if (revoke) {
        explicitRemoval = refusal !== 'revoked'
        refusal = 'revoked'
      } else {
        refusal ??= 'local'
      }

      try {
        document.cookie = cookie
      } catch {
        // The local refusal and deletion still apply if the browser blocks storage.
      }

      refresh()
    },
    dispose() {
      cancelPrompt()
      listeners?.abort()
      listeners = undefined
      stop?.()
      stop = undefined
      current = undefined
    },
  }
}
