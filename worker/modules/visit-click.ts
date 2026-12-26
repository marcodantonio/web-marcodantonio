import { dictionary } from '@/i18n'
import { getCvDownloadPath } from '@/lib/cv'
import { explorePath, homePath, missingPath, privacyPath } from '@/lib/locale'
import { socialLinks } from '@/site'

const paths = [homePath, privacyPath, explorePath].flatMap((path) => [path('it'), path('en')])
const pages = new Set([...paths, missingPath('it'), missingPath('en')])
const links = new Set([
  ...paths,
  getCvDownloadPath('it'),
  getCvDownloadPath('en'),
  ...socialLinks.map(({ href }) => href),
])
const places = new Set([
  'home',
  ...Object.keys(dictionary.en.nav).map((id) => (id === 'experience' ? 'path' : id)),
  ...dictionary.en.projects.items.map(({ short }) => `projects: ${short}`),
])
const views = new Set([...pages, ...places])

function publicLabel(value: string, allowed: ReadonlySet<string>): string {
  const label = value.split(/[?#]/u, 1)[0]!

  return !value.includes('\0') && allowed.has(label) ? label : 'other'
}

/** Only localized portfolio pages can identify an opening. */
export const visitPage = (name: string) => publicLabel(name, pages)

/** Historical views may identify a page, a chapter or a project. */
export const visitView = (name: string) => publicLabel(name, views)

/** Reduce a link before queuing it. A relative href is never a button label. */
export function linkTarget(name: string): string {
  if (name.includes('\0')) {
    return 'other'
  }

  if (/^mailto:/iu.test(name)) {
    return 'mailto'
  }

  if (/^blob:/iu.test(name)) {
    return 'blob'
  }

  if (/^(?:\/(?:en)?)?#(?:content|home|about|projects|experience|skills|ask|contact)$/u.test(name)) {
    return name
  }

  return publicLabel(name, links)
}

/** The API accepts both public links and plain control names. */
export function clickTarget(name: string): string {
  // The suggested questions in the chat end with a literal question mark.
  return /^[a-zA-Z0-9 ,.'!()+&-]+\??$/u.test(name) && /[a-zA-Z]/u.test(name) ? name : linkTarget(name)
}

/** A click can only refer to an existing chapter or project. */
export const clickPlace = (place: string) => (!place || places.has(place) ? place : 'other')
