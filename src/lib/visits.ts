import { enLabels } from '@/i18n/control-labels'
import { visitLocale } from '@/lib/visit-labels'
import { createVisitClient } from '@/lib/visit-tracking'
import { stableName } from '@/lib/visit-batch'
import { clickPlace, clickTarget, linkTarget, visitPage } from '../../worker/modules/visit-click.ts'

const endpoint = '/api/visits'

const transport = {
  send(body: BodyInit) {
    return fetch(endpoint, {
      method: 'POST',
      body,
      keepalive: true,
      referrerPolicy: 'origin',
      headers: { 'Content-Type': 'application/json' },
    })
  },
  forgetVisits() {
    return fetch(endpoint, { method: 'DELETE', keepalive: true, referrerPolicy: 'origin' })
  },
}

function request(_url: string, options: RequestInit) {
  return options.method === 'DELETE' ? transport.forgetVisits() : transport.send(options.body!)
}

const visits = createVisitClient(request, visitLocale)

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
export function startVisits(onConsentLost?: () => void): () => void {
  return visits.start({
    onConsentLost,
    page: () => visitPage(window.location.pathname),
    language: () => document.documentElement.lang,
    theme: () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    placeNow,
    nameOf,
  })
}

/** Request removal after any in-flight sends have completed. */
export const forgetVisits = visits.forget
