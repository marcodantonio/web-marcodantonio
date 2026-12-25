import { dictionary, type Lang } from '@/i18n'
import { absoluteUrl, siteProfile, skillGroups, socialLinks } from '@/site'
import { explorePath, homePath, isExplore, privacyPath } from '@/lib/locale'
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

const LOCALES: Record<Lang, { path: string; locale: string; description: string; image: string; imageText: string }> = {
  it: {
    path: '/',
    locale: 'it_IT',
    description:
      "Portfolio di Marco D'Antonio, software developer: sviluppo web, AI, computer vision e infrastrutture. Progetti, percorso e contatti.",
    image: '/share-it.jpg',
    imageText: "Marco D'Antonio, software developer. Portfolio con forme 3D fatte di blocchi.",
  },
  en: {
    path: '/en',
    locale: 'en_US',
    description:
      "Portfolio of Marco D'Antonio, software developer: web development, AI, computer vision and infrastructure. Projects, timeline and contact.",
    image: '/share-en.jpg',
    imageText: "Marco D'Antonio, software developer. Portfolio with 3D shapes made of blocks.",
  },
}

/** The same page in each language. The first address also serves everybody else. */
export const alternates = { it: absoluteUrl('/'), en: absoluteUrl('/en'), 'x-default': absoluteUrl('/') }

/** The browser colors its bars like the page. The stage changes this color with each chapter. */
export const themeColors = [
  { media: '(prefers-color-scheme: light)', color: PALETTES.light.home.ground },
  { media: '(prefers-color-scheme: dark)', color: PALETTES.dark.home.ground },
]

export function getHomeHead(lang: Lang): PageHead {
  const { path, locale, description, image, imageText } = LOCALES[lang]

  return {
    title: TITLE,
    description,
    canonical: absoluteUrl(path),
    languages: alternates,
    facts: getPersonJsonLd(lang),
    card: {
      url: absoluteUrl(path),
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

export const privacyAlternates = alternatesOf(privacyPath)
export const exploreAlternates = alternatesOf(explorePath)

export function getPrivacyHead(lang: Lang): PageHead {
  const { title, sub } = dictionary[lang].privacy

  return { title: titled(title), description: sub, canonical: privacyAlternates[lang], languages: privacyAlternates }
}

export function getExploreHead(lang: Lang): PageHead {
  const { title, sub } = dictionary[lang].explore

  return { title: titled(title), description: sub, canonical: exploreAlternates[lang], languages: exploreAlternates }
}

/** Title of a page that opens without a page load. */
export function titleOf(path: string): string | undefined {
  if (path === homePath('it') || path === homePath('en')) {
    return TITLE
  }

  const lang: Lang = path.startsWith('/en/') ? 'en' : 'it'

  return [getExploreHead(lang), getPrivacyHead(lang)][isExplore(path) ? 0 : path === privacyPath(lang) ? 1 : 2]?.title
}

function getPersonJsonLd(lang: Lang) {
  const { path, description } = LOCALES[lang]
  const url = absoluteUrl(path)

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
