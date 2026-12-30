import { locale } from './locales.ts'

import { languageCookie } from './language-cookie.ts'

export function rememberLanguage(value: string) {
  if (!locale.isLocale(value)) return
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = languageCookie + '=' + value + '; Path=/; Max-Age=31536000; SameSite=Lax' + secure
}
