import { visitSource } from '../../worker/modules/visit-source.ts'
import { documentTheme } from './theme-preference.ts'

/** Both visit methods use same-origin cookies and reject redirects, including during page exit. */
export const visitTransport = {
  mode: 'same-origin',
  credentials: 'same-origin',
  redirect: 'error',
  keepalive: true,
  referrerPolicy: 'origin',
} as const satisfies RequestInit

/** Only site code resolves page and control names. Never infer them from arbitrary URLs or text. */
export type VisitAdapter = {
  page: () => string
  nameOf: (target: Element) => string | null | undefined
  placeNow?: () => string
  language?: (() => string) | undefined
  theme?: () => 'dark' | 'light'
  canSend?: () => boolean
  onConsentLost?: (() => void) | undefined
}

/** A fixed public route is supplied only by sites that bind a clock to one page. */
export type VisitStartOptions<Page extends string = never> = Pick<VisitAdapter, 'language' | 'onConsentLost'> &
  ([Page] extends [never] ? { page?: never } : { page: Page })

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

// Ignore both the panel and its external settings controls, including nested icons.
const consentControls = [
  '#consent',
  '[data-part="consent"]',
  '[data-part="visit-consent"]',
  '[aria-controls~="consent"]',
  '[aria-controls~="visit-consent"]',
  '[popovertarget="consent"]',
].join(', ')

/** Resolve live dimensions only when the consent clock asks for them. */
export function visitAdapter(site: VisitAdapter) {
  const eligible = () => !site.canSend || site.canSend()
  const place = site.placeNow ?? site.page

  return {
    eligible,
    language: site.language ?? (() => document.documentElement.lang),
    theme: site.theme ?? documentTheme,
    clock: {
      openingName: site.page,
      sourceNow: () => (eligible() ? sourceNow() : ''),
      placeNow: () => (eligible() ? place() : ''),
      nameOf(target: Element) {
        if (!eligible() || target.closest(consentControls)) {
          return undefined
        }

        // Never derive analytics labels from credential controls, even in a public document.
        if (
          target.closest(
            'input[type="password"], [autocomplete="one-time-code"], [autocomplete="current-password"], [autocomplete="new-password"]'
          )
        ) {
          return undefined
        }

        return site.nameOf(target)
      },
      onConsentLost: site.onConsentLost,
    },
  }
}
