import { startVisits } from '../../src/lib/visits'

/** Portfolio routes and expected visit dimensions. */
export const site = {
  mode: 'resolve',
  path: '/',
  page: '/',
  href: '/privacy',
  click: '/privacy',
  place: 'home',
  language: 'language',
  theme: 'dark',
}

/** Start the real adapter with the public page contract for this site. */
export function start(language: () => string, onConsentLost: () => void) {
  return startVisits({ language, onConsentLost })
}

/** The portfolio needs no extra theme rules in this fixture. */
export const themeCss = ''
