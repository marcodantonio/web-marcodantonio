import type { LocalePolicy } from '../../src/i18n/locale.ts'
import { languageCookie } from '../../src/i18n/language-cookie.ts'
import { readCookie } from './session-cookie.ts'

type SiteLocale<L extends string> = Pick<LocalePolicy<L>, 'preferred'>

/** The stored choice comes before the browser languages. */
export function preferredLanguage<L extends string>(request: Request, locale: SiteLocale<L>) {
  return locale.preferred({
    stored: readCookie(request.headers.get('Cookie'), languageCookie),
    accepted: request.headers.get('Accept-Language'),
  })
}

/** Only forward campaign attribution. Credentials must never propagate into a home URL. */
export function localizedHome(request: Request, locale: SiteLocale<string>) {
  const url = new URL(request.url)
  for (const name of new Set(url.searchParams.keys())) {
    if (!/^(?:utm_(?:source|medium|campaign|term|content|id)|gclid|fbclid)$/u.test(name)) url.searchParams.delete(name)
  }
  return new Response(null, {
    status: 307,
    headers: {
      Location: '/' + preferredLanguage(request, locale) + url.search,
      'Cache-Control': 'private, no-store',
      Vary: 'Accept-Language, Cookie',
    },
  })
}
