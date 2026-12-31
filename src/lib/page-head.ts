/** What the preview of a shared link shows. */
type SocialCard = {
  site: string
  locale: string
  otherLocales?: string[]
  type?: 'website' | 'profile' | 'product' | 'article'
  image?: string | undefined
  imageText?: string
  /** More Open Graph properties of this type, such as the date of an article. */
  details?: Record<string, string>
}

/** What the head of a page says about it. */
export type PageHead = {
  title: string
  description?: string | undefined
  canonical?: string | undefined
  /** The same page in each language. */
  languages?: Record<string, string> | undefined
  /** A page with an address is public. Use false to keep it out of the search results. */
  indexed?: boolean
  card?: SocialCard
  /** Facts for search engines, in the words of schema.org. */
  facts?: object | undefined
}

/** A page without a public address never enters the search results. */
export function robotsOf({ canonical, indexed = true }: PageHead) {
  return canonical && indexed ? 'index, follow, max-image-preview:large' : 'noindex'
}

/** Text that is safe inside a script element. */
export const factsJson = (facts: object) => JSON.stringify(facts).replaceAll('<', '\\u003c')

/** The same preview in the static HTML and after a change of page in the browser. */
export function socialTags({ card, title, description, canonical }: PageHead): Record<string, string>[] {
  if (!card || !description) {
    return []
  }

  const { site, locale, otherLocales = [], type = 'website', image, imageText, details = {} } = card
  const property = (name: string, content: string) => ({ property: name, content })

  return [
    property('og:type', type),
    ...Object.entries(details).map(([name, content]) => property(name, content)),
    property('og:site_name', site),
    property('og:title', title),
    property('og:description', description),
    ...(canonical ? [property('og:url', canonical)] : []),
    property('og:locale', locale),
    ...otherLocales.map((other) => property('og:locale:alternate', other)),
    ...(image
      ? [property('og:image', image), property('og:image:width', '1200'), property('og:image:height', '630')]
      : []),
    ...(image && imageText ? [property('og:image:alt', imageText)] : []),
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}
