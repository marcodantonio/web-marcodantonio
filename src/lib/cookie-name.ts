/** The prefix ties a cookie to this host. It needs HTTPS, so local HTTP uses the bare name. */
export const cookieName = (name: string, secure: boolean) => (secure ? '__Host-' : '') + name

/** Only the address of the page or request decides. A forwarded header could be false. */
export const isSecureUrl = (url: string) => new URL(url).protocol === 'https:'

/** The page reads only this cookie, to send its value back as proof. */
export const csrfCookie = 'csrf'

/** Read the proof from document.cookie or from a Cookie header. */
export function readCsrf(cookies: string, url: string) {
  const start = cookieName(csrfCookie, isSecureUrl(url)) + '='
  const pair = cookies.split(';').find((part) => part.trim().startsWith(start))

  try {
    return decodeURIComponent(pair?.trim().slice(start.length) ?? '') || null
  } catch {
    return null
  }
}
