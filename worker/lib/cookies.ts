import { cookieName } from '../../src/lib/cookie-name.ts'
import { readDecodedCookie } from './session-cookie.ts'

type CookieRules = {
  secure: boolean
  /** Lax lets a link from another site open the page. Only a form sent by a provider needs None. */
  sameSite?: 'Lax' | 'None'
  /** Page code can read it. */
  readable?: boolean
}

/** One form for every cookie of the Worker. Zero seconds deletes it. */
export function writeCookie(name: string, value: string, seconds: number, rules: CookieRules) {
  const { secure, sameSite = 'Strict', readable = false } = rules

  return [
    cookieName(name, secure) + '=' + encodeURIComponent(value),
    'Path=/',
    'Max-Age=' + Math.floor(seconds),
    ...(readable ? [] : ['HttpOnly']),
    // Browsers refuse SameSite=None without Secure, and accept Secure on a local HTTP address.
    ...(secure || sameSite === 'None' ? ['Secure'] : []),
    'SameSite=' + sameSite,
  ].join('; ')
}

/** Read a cookie that writeCookie wrote for the same address. */
export function readSiteCookie(header: string | null | undefined, name: string, secure: boolean) {
  return readDecodedCookie(header, cookieName(name, secure)) || null
}
