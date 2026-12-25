import { dictionary } from '@/i18n'
import { stableName, type VisitEvent } from '@/lib/visits'

const ADDRESS = '/api/visits'
const SEND_EVERY = 15
/** After this many seconds without a sign of life, reading time stops. */
const IDLE_AFTER = 60

/** The chapter in the middle of the window, with the project that it shows. */
function placeNow(): string {
  const chapters = Array.from(document.querySelectorAll<HTMLElement>('main [data-chapter]'))
  const chapter = chapters.findLast((node) => node.getBoundingClientRect().top <= window.innerHeight / 2)

  if (!chapter) {
    return ''
  }

  const shown = Array.from(chapter.querySelectorAll("[data-part='project']")).findIndex((node) =>
    node.matches("[data-state='active']")
  )

  return shown < 0
    ? chapter.dataset.chapter!
    : `${chapter.dataset.chapter}: ${dictionary.en.projects.items[shown]?.short ?? ''}`
}

/** Name of what a click hit: the address of a link, the English text of a button, or the 3D scene. */
function nameOf(target: Element): string | null {
  const control = target.closest('a, button')

  if (control) {
    const href = control.getAttribute('href')

    return href
      ? href.replace(/^mailto:.*/, 'mailto')
      : stableName((control.getAttribute('aria-label') ?? control.textContent ?? '').trim())
  }

  const onScene =
    document.documentElement.dataset.stage === 'on' &&
    target.closest('main') &&
    !target.closest('input, textarea, label')

  return onScene ? '3D scene' : null
}

/** The site that sent the visitor, or the `utm_source` of the link. */
function sourceNow(): string {
  const tagged = new URLSearchParams(window.location.search).get('utm_source')

  if (tagged) {
    return tagged.slice(0, 200)
  }

  const from = document.referrer ? new URL(document.referrer).hostname : ''

  return from === window.location.hostname ? '' : from
}

/** Counts what the visitor sees and clicks. Call it only after a yes. It returns the function that stops it. */
export function startTracking(): () => void {
  const listeners = new AbortController()
  const { signal } = listeners
  const source = sourceNow()
  const seen = new Map<string, number>()
  let events: Partial<VisitEvent>[] = [{ kind: 'open', name: window.location.pathname }]
  let alive = Date.now()

  const send = () => {
    seen.forEach((seconds, name) => events.push({ kind: 'view', name, seconds }))
    seen.clear()

    if (!events.length) {
      return
    }

    const root = document.documentElement
    const body = JSON.stringify({
      page: window.location.pathname,
      lang: root.lang,
      theme: root.dataset.theme === 'dark' ? 'dark' : 'light',
      source,
      events: events.slice(0, 50),
    })

    events = []
    // `keepalive` lets the last batch leave after the page closes. A lost batch must not disturb the visitor.
    fetch(ADDRESS, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(
      () => undefined
    )
  }

  const wake = () => {
    alive = Date.now()
  }

  let ticks = 0
  const clock = setInterval(() => {
    const place = placeNow()

    if (place && !document.hidden && Date.now() - alive < IDLE_AFTER * 1000) {
      seen.set(place, (seen.get(place) ?? 0) + 1)
    }

    if (++ticks % SEND_EVERY === 0) {
      send()
    }
  }, 1000)

  for (const sign of ['scroll', 'pointermove', 'pointerdown', 'keydown']) {
    window.addEventListener(sign, wake, { passive: true, signal })
  }

  // Before the page reacts: a click can remove the button that it hit.
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element
      const name = target.closest("[data-part='consent']") ? null : nameOf(target)

      if (name) {
        events.push({ kind: 'click', name: name.slice(0, 200), place: placeNow() })
      }
    },
    { capture: true, signal }
  )

  document.addEventListener('visibilitychange', () => document.hidden && send(), { signal })
  window.addEventListener('pagehide', send, { signal })
  send()

  return () => {
    clearInterval(clock)
    listeners.abort()
  }
}

/** Deletes everything that the server knows about this browser. */
export const forgetVisits = () => fetch(ADDRESS, { method: 'DELETE', keepalive: true }).catch(() => undefined)
