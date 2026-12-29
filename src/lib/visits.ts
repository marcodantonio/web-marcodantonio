import { enLabels } from '@/i18n/control-labels'
import { visitLocale } from '@/lib/visit-labels'
import { visitTransport, type VisitStartOptions } from '@/lib/visit-adapter'
import { createVisitClient } from '@/lib/visit-tracking'
import { stableName } from '@/lib/visit-batch'
import { clickPlace, clickTarget, linkTarget, visitPage } from '../../worker/modules/visit-click.ts'

const endpoint = '/api/visits'
const { mode, credentials, redirect } = visitTransport

function send({ body = null, keepalive = true, referrerPolicy = 'origin' }: RequestInit) {
  return fetch(endpoint, {
    method: 'POST',
    body,
    headers: { 'Content-Type': 'application/json' },
    mode,
    credentials,
    redirect,
    keepalive,
    referrerPolicy,
  })
}

function forgetVisits({ keepalive = true, referrerPolicy = 'origin' }: RequestInit) {
  return fetch(endpoint, { method: 'DELETE', mode, credentials, redirect, keepalive, referrerPolicy })
}

function requestVisits(url: string, options: RequestInit) {
  if (url !== endpoint || (options.method !== 'POST' && options.method !== 'DELETE')) {
    throw new Error('Invalid visit request')
  }

  return options.method === 'POST' ? send(options) : forgetVisits(options)
}

const visits = createVisitClient(requestVisits, visitLocale)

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

  return clickPlace(shown < 0 ? name : `${name}: ${enLabels.projects[shown] ?? ''}`)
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

/** Start the portfolio clock only after consent. */
export function startVisits({ language, onConsentLost }: VisitStartOptions = {}): () => void {
  return visits.start({
    language,
    onConsentLost,
    page: () => visitPage(window.location.pathname),
    placeNow,
    nameOf,
  })
}

/** Request removal after any in-flight sends have completed. */
const forget = visits.forget
export { forget as forgetVisits }
