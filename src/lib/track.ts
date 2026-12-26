import { dictionary } from '@/i18n'
import { revokeVisits, startVisitTracking } from '@/lib/visit-tracking'
import { stableName } from '@/lib/visits'
import { clickPlace, clickTarget, linkTarget, visitPage } from '../../worker/modules/visit-click.ts'
import { visitSource } from '../../worker/modules/visit-source.ts'

const ADDRESS = '/api/visits'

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

  const name = chapter.dataset.chapter!

  return clickPlace(shown < 0 ? name : `${name}: ${dictionary.en.projects.items[shown]?.short ?? ''}`)
}

/** Capture a public destination, an English control label or the 3D scene. */
function nameOf(target: Element): string | null {
  if (target.closest("[data-part='consent']")) {
    return null
  }

  const control = target.closest('a, button')

  if (control) {
    if (control.tagName !== 'BUTTON') {
      const href = control.getAttribute('href')

      return href ? linkTarget(href) : null
    }

    const text = (control.getAttribute('aria-label') ?? control.textContent ?? '').trim()

    return text ? clickTarget(stableName(text)) : null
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
    return visitSource(tagged)
  }

  const from = document.referrer ? new URL(document.referrer).hostname : ''

  return from === window.location.hostname ? '' : visitSource(from)
}

/** Counts what the visitor sees and clicks. Call it only after a yes. It returns the function that stops it. */
export function startTracking(onConsentLost?: () => void): () => void {
  return startVisitTracking({
    onConsentLost,
    sourceNow,
    placeNow,
    nameOf,
    send({ source, events, keepalive }) {
      const root = document.documentElement
      const body = JSON.stringify({
        page: visitPage(window.location.pathname),
        lang: root.lang,
        theme: root.dataset.theme === 'dark' ? 'dark' : 'light',
        source,
        events: events.map((event) => (event.kind === 'open' ? { ...event, name: visitPage(event.name) } : event)),
      })

      return fetch(ADDRESS, {
        method: 'POST',
        body,
        keepalive,
        referrerPolicy: 'origin',
        headers: { 'Content-Type': 'application/json' },
      })
    },
  })
}

/** Deletes everything that the server knows about this browser. */
export const forgetVisits = () =>
  revokeVisits(() => fetch(ADDRESS, { method: 'DELETE', keepalive: true, referrerPolicy: 'origin' }))
