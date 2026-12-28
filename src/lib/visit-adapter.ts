import { visitSource } from '../../worker/modules/visit-source.ts'
import type { VisitWireEvent } from './visit-data.ts'

/** Only site code resolves page and control names. Never infer them from arbitrary URLs or text. */
export type VisitAdapter = {
  page: () => string
  nameOf: (target: Element) => string | null | undefined
  placeNow?: () => string
  language?: () => string
  theme?: () => 'dark' | 'light'
  canSend?: () => boolean
  previousPage?: () => string | undefined
  onDispatch?: (events: readonly VisitWireEvent[]) => void
  onConsentLost?: (() => void) | undefined
}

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

const consentControls = '#consent, [data-part="consent"], [data-part="visit-consent"]'

/** Resolve live dimensions only when the consent clock asks for them. */
export function visitAdapter(site: VisitAdapter) {
  const eligible = () => !site.canSend || site.canSend()
  const place = site.placeNow ?? site.page

  return {
    eligible,
    language: site.language ?? (() => document.documentElement.lang),
    theme: site.theme ?? (() => (document.documentElement.dataset['theme'] === 'dark' ? 'dark' : 'light')),
    clock: {
      openingName: site.page,
      sourceNow: () => (eligible() ? sourceNow() : ''),
      placeNow: () => (eligible() ? place() : ''),
      nameOf(target: Element) {
        if (!eligible() || target.closest(consentControls)) {
          return undefined
        }

        return site.nameOf(target)
      },
      onConsentLost: site.onConsentLost,
    },
  }
}
