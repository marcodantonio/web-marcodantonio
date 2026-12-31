import type { LocalePolicy } from './locale.ts'

/** Build the language part of document paths for the languages of one site. */
export function createLanguagePaths<L extends string>(locale: Pick<LocalePolicy<L>, 'languages' | 'isLocale'>) {
  /** One static document per supported language. */
  function languagePaths() {
    return locale.languages.map((lang) => ({ params: { lang }, props: { language: lang } }))
  }

  /** Strip only the initial language segment. Keep identifiers and query strings intact. */
  function documentPathname(path: string) {
    const language = path.split(/[/?#]/u, 2)[1]

    if (!path.startsWith('/') || !locale.isLocale(language)) {
      return path
    }

    const suffix = path.slice(language.length + 1)

    return suffix.startsWith('/') ? suffix : '/' + suffix
  }

  /** Use only for application links, never for API endpoints or external redirects. */
  function languageHref(path: string, lang: L) {
    if (!path.startsWith('/') || path.startsWith('//')) {
      return path
    }

    const local = documentPathname(path)

    return '/' + lang + (local === '/' ? '' : local)
  }

  /** Parse an application return path once, before applying workspace permissions. */
  function localReturnPath(input: string | null | undefined) {
    if (
      !input ||
      input.length > 2048 ||
      input.trim() !== input ||
      !input.startsWith('/') ||
      input.startsWith('//') ||
      input.includes('\\') ||
      Array.from(input).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
    ) {
      return null
    }

    const base = 'https://application.invalid'

    try {
      const { origin, pathname, search, hash } = new URL(input, base)
      if (origin !== base || pathname.startsWith('//')) {
        return null
      }

      const segments = pathname.split('/').map((part) => decodeURIComponent(part))
      if (segments.some((part) => part.includes('/') || part.includes('\\'))) {
        return null
      }

      const decoded = segments.join('/')
      const area = (documentPathname(decoded).split('/')[1] ?? '').toLowerCase()

      return { area, pathname: decoded, path: pathname + search + hash }
    } catch {
      return null
    }
  }

  return { languagePaths, documentPathname, languageHref, localReturnPath }
}
