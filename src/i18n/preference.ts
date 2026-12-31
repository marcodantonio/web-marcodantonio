import type { LocalePolicy } from './locale.ts'
import { languageCookie } from './language-cookie.ts'

/** Keep the choice for a year. A value outside the languages of the site changes nothing. */
export function rememberLanguage(value: string, locale: Pick<LocalePolicy<string>, 'isLocale'>) {
  if (!locale.isLocale(value)) return
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = languageCookie + '=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax' + secure
}
