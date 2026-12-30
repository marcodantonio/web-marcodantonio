import { prepareDocumentCatalog, type TranslationResource } from './catalog.ts'
import { locale } from './locales.ts'

type Language = (typeof locale.languages)[number]
type Preparation = (lang: string, pathname: string) => Promise<unknown>
type Navigation = {
  loader: () => Promise<void>
  signal: AbortSignal
  defaultPrevented: boolean
  newDocument: { documentElement: { lang: string } }
  to: URL
}

const preparations = new Set<Preparation>()

/** Load every registered scope from the final document after redirects, before the Astro swap. */
function prepareNavigation(event: Navigation) {
  const loadPage = event.loader
  event.loader = async () => {
    await loadPage()
    if (event.defaultPrevented || event.signal.aborted) return
    const language = event.newDocument.documentElement.lang
    await Promise.all(Array.from(preparations, (start) => start(language, event.to.pathname)))
  }
}

/** SSR preloads all dictionaries. Browsers load only the scopes required by the document. */
export function prepareSiteCatalog<T extends TranslationResource>(
  loaders: Record<Language, () => Promise<T>>,
  options: {
    defaults?: Record<string, string>
    select?: (tag: string, path: string) => Language[]
  } = {}
) {
  const select = options.select ?? ((documentLanguage: string) => [locale.preferred({ documentLanguage })])
  const browser = globalThis as {
    document?: { addEventListener?: (name: string, handler: (event: Navigation) => void) => void }
    location?: { pathname: string }
  }
  const ready = prepareDocumentCatalog(
    loaders,
    (tag) => select(tag, browser.location?.pathname ?? '/'),
    options.defaults
  )
  if (browser.document?.addEventListener) {
    if (!preparations.size) {
      browser.document.addEventListener('astro:before-preparation', prepareNavigation)
    }
    preparations.add(async (tag, pathname) => {
      const catalog = await ready
      return Promise.all(select(tag, pathname).map(catalog.load))
    })
  }
  return ready
}
