import { anchors, externalTargets, pages, pathsAndDownloads, places, views } from '../../src/lib/visit-labels.ts'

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
