import { enLabels } from '../i18n/control-labels.ts'
import { locale } from '../i18n/locales.ts'
import { getCvDownloadPath } from './cv.ts'
import { explorePath, homePath, missingPath, privacyPath } from './locale.ts'

const paths = [homePath, privacyPath, explorePath].flatMap((path) => [path('it'), path('en')])

/** Public routes that can appear in an opening event. */
export const pages = new Set([...paths, missingPath('it'), missingPath('en')])
/** Only published destinations and the two CV files qualify as internal links. */
export const pathsAndDownloads = new Set([...paths, getCvDownloadPath('it'), getCvDownloadPath('en')])
/** Only these public profile links can be stored or displayed from historical clicks. */
export const externalTargets = ['https://linkedin.com/in/marcodantonio00', 'https://github.com/marcodantonio']
/** Chapter and project names accepted for click locations. */
export const places = new Set([
  'home',
  ...Object.keys(enLabels.nav).map((id) => (id === 'experience' ? 'path' : id)),
  ...enLabels.projects.map((short) => `projects: ${short}`),
])
/** Historical views can identify a route or a section. */
export const views = new Set([...pages, ...places])

/** Public anchors in the order used by the standalone report. */
export const anchors = ['content', 'home', 'about', 'projects', 'experience', 'skills', 'ask', 'contact']

/** Use the same language field in requests and reports. */
export const visitLocale = { languages: locale.languages } as const

const links = new Set([...pathsAndDownloads, ...externalTargets])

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

  const anchor = /^(?:\/(?:it|en)?)?#([a-z]+)$/u.exec(name)?.[1]

  if (anchor && anchors.includes(anchor)) {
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

/** What the reader of a batch accepts on this site. */
export const visitRules = {
  ...visitLocale,
  maxPlace: 80,
  page: visitPage,
  open: visitPage,
  view: visitView,
  click: clickTarget,
  place: clickPlace,
}
