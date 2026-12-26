/** Shared by the browser and the Worker. Only a single unambiguous yes permits statistics. */
export type Choice = 'yes' | 'no'
/** Cookie set by the visitor's choice and checked on each batch. */
export const CONSENT_COOKIE = 'consent'
/** Maximum lifetime of the choice and the visit identifier, in seconds. */
export const CONSENT_SECONDS = 180 * 24 * 60 * 60

/** A browser may send more than one cookie with this name for different paths. */
export function readChoice(cookies: string): Choice | undefined {
  const prefix = CONSENT_COOKIE + '='
  const matches = cookies.split(/;\s*/).filter((part) => part.startsWith(prefix))

  if (matches.length !== 1) {
    return undefined
  }

  const value = matches[0]?.slice(prefix.length)

  return value === 'yes' || value === 'no' ? value : undefined
}
