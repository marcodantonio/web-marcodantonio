import { submitConsent, watchVisitConsent, type Choice } from './consent-state'
import { forgetVisits, startVisits } from './visits'

/** Use the same delayed prompt on the interactive homepage and on static documents. */
export function bindConsentPopover(panel: HTMLElement, changed: (choice: Choice | undefined) => void) {
  const events = new AbortController()
  const visits = watchVisitConsent((onConsentLost) => startVisits({ onConsentLost }), forgetVisits, changed)
  visits.ask(() => panel.showPopover())

  for (const button of panel.querySelectorAll('button')) {
    button.addEventListener(
      'click',
      () => {
        if (submitConsent(visits, button.value)) {
          panel.hidePopover()
        }
      },
      { signal: events.signal }
    )
  }

  return () => {
    events.abort()
    visits.dispose()
  }
}
