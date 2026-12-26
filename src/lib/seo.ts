import { dictionary, getHomeSeo, type Lang } from '@/i18n'
import { absoluteUrl, siteProfile, skillGroups, socialLinks } from '@/site'
import { explorePath, homePath, isExplore, missingPath, privacyPath } from '@/lib/locale'
import { PALETTES } from '@/features/stage/lib/palette'

const TITLE = `${siteProfile.name} - Software Developer, AI & Infrastructure`
const PERSON = absoluteUrl('/#person')
const WEBSITE = absoluteUrl('/#website')

/** What the head of a page says about it. */
export type PageHead = {
  title: string
  description?: string
  canonical?: string
  /** The same page in each language. */
  languages?: Record<string, string>
  /** False for a page that search engines must not show. */
  indexed?: boolean
  /** The card of a shared link. */
  card?: { url: string; locale: string; otherLocales: string[]; image: string; imageText: string }
  /** Facts for search engines, in the words of schema.org. */
  facts?: object
}

const LOCALES: Record<Lang, { locale: string; image: string }> = {
  it: { locale: 'it_IT', image: '/share-it.jpg' },
  en: { locale: 'en_US', image: '/share-en.jpg' },
}

/** The same page in each language. The first address also serves everybody else. */
export const alternates = { it: absoluteUrl('/'), en: absoluteUrl('/en'), 'x-default': absoluteUrl('/') }

/** The browser colors its bars like the page. The stage changes this color with each chapter. */
export const themeColors = [
  { media: '(prefers-color-scheme: light)', color: PALETTES.light.home.ground },
  { media: '(prefers-color-scheme: dark)', color: PALETTES.dark.home.ground },
]

/** Use the same localized description for the page, preview and profile. */
export function getHomeHead(lang: Lang): PageHead {
  const { locale, image } = LOCALES[lang]
  const { description, imageText } = getHomeSeo(lang)
  const url = alternates[lang]

  return {
    title: TITLE,
    description,
    canonical: url,
    languages: alternates,
    facts: getPersonJsonLd(lang, url, description),
    card: {
      url,
      locale,
      image: absoluteUrl(image),
      imageText,
      otherLocales: Object.values(LOCALES)
        .map((other) => other.locale)
        .filter((other) => other !== locale),
    },
  }
}

const titled = (title: string) => `${title} - ${siteProfile.name}`

/** A page that does not exist has no address to share or to index. */
export const getMissingHead = (lang: Lang): PageHead => ({
  title: titled(dictionary[lang].missing.title),
  indexed: false,
})

const alternatesOf = (pathOf: (lang: Lang) => string) => ({
  it: absoluteUrl(pathOf('it')),
  en: absoluteUrl(pathOf('en')),
  'x-default': absoluteUrl(pathOf('it')),
})

/** Language links for the privacy notice and sitemap. */
export const privacyAlternates = alternatesOf(privacyPath)
/** Language links for the map and sitemap. */
export const exploreAlternates = alternatesOf(explorePath)

/** Use the privacy notice heading and introduction in search results. */
export function getPrivacyHead(lang: Lang): PageHead {
  const { title, sub } = dictionary[lang].privacy

  return { title: titled(title), description: sub, canonical: privacyAlternates[lang], languages: privacyAlternates }
}

/** Use the localized map title and description for both map routes. */
export function getExploreHead(lang: Lang): PageHead {
  const { title, sub } = dictionary[lang].explore

  return { title: titled(title), description: sub, canonical: exploreAlternates[lang], languages: exploreAlternates }
}

/** Choose the translated head while keeping the original URL of a missing page. */
export function headOf(path: string, lang: Lang): PageHead | undefined {
  if (path === homePath('it') || path === homePath('en')) {
    return getHomeHead(lang)
  }

  if (isExplore(path)) {
    return getExploreHead(lang)
  }

  if (path === privacyPath('it') || path === privacyPath('en')) {
    return getPrivacyHead(lang)
  }

  if (path === missingPath('it') || path === missingPath('en')) {
    return getMissingHead(lang)
  }

  return undefined
}

/** Use the same social preview in static HTML and after client-side navigation. */
export function socialTags({ card, title, description }: PageHead) {
  if (!card || !description) {
    return []
  }

  return [
    { property: 'og:type', content: 'profile' },
    { property: 'profile:first_name', content: 'Marco' },
    { property: 'profile:last_name', content: "D'Antonio" },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: card.url },
    { property: 'og:site_name', content: siteProfile.name },
    { property: 'og:locale', content: card.locale },
    ...card.otherLocales.map((content) => ({ property: 'og:locale:alternate', content })),
    { property: 'og:image', content: card.image },
    { property: 'og:image:type', content: 'image/jpeg' },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: card.imageText },
    { name: 'twitter:card', content: 'summary_large_image' },
  ]
}

function getPersonJsonLd(lang: Lang, url: string, description: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': PERSON,
        name: siteProfile.name,
        jobTitle: siteProfile.jobTitle,
        url: absoluteUrl('/'),
        image: absoluteUrl('/portrait.jpg'),
        description,
        email: siteProfile.email,
        sameAs: socialLinks.map((link) => link.href),
        homeLocation: { '@type': 'Place', name: siteProfile.location },
        worksFor: { '@type': 'Organization', name: 'Netsons' },
        alumniOf: { '@type': 'CollegeOrUniversity', name: "University of L'Aquila" },
        affiliation: { '@type': 'CollegeOrUniversity', name: 'Polytechnic University of Turin' },
        knowsLanguage: ['it', 'en'],
        knowsAbout: skillGroups.flatMap(({ skills }) => skills),
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE,
        url: absoluteUrl('/'),
        name: siteProfile.name,
        inLanguage: ['it', 'en'],
        publisher: { '@id': PERSON },
      },
      {
        '@type': 'ProfilePage',
        '@id': `${url}#webpage`,
        url,
        name: TITLE,
        description,
        inLanguage: lang,
        isPartOf: { '@id': WEBSITE },
        mainEntity: { '@id': PERSON },
      },
    ],
  }
}
