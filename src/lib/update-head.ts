import type { Language } from '@/i18n'
import { factsJson, socialTags } from '@/lib/page-head'
import { headOf } from '@/lib/seo'

/** Refresh only the values managed by the site when the page or its language changes. */
export function updateHead(path: string, language: Language) {
  const page = headOf(path, language)

  if (!page) {
    return
  }

  document.title = page.title
  const head = document.head
  const summary = head.querySelector<HTMLMetaElement>('meta[name="description"]')
  const canonical = head.querySelector<HTMLLinkElement>('link[rel="canonical"]')

  if (summary && page.description) {
    summary.content = page.description
  }

  if (canonical && page.canonical) {
    canonical.href = page.canonical
  }

  for (const link of head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]')) {
    const url = page.languages?.[link.hreflang]

    if (url) {
      link.href = url
    }
  }

  for (const node of head.querySelectorAll(
    'meta[property^="og:"], meta[property^="profile:"], meta[name="twitter:card"], script[type="application/ld+json"]'
  )) {
    node.remove()
  }

  for (const values of socialTags(page)) {
    const meta = document.createElement('meta')

    for (const [field, value] of Object.entries(values)) {
      meta.setAttribute(field, value)
    }

    head.appendChild(meta)
  }

  if (page.facts) {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.textContent = factsJson(page.facts)
    head.appendChild(script)
  }
}
