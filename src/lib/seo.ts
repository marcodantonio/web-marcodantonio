import { localizedUrls } from './locale-urls'
import type { PageHead } from './page-head'
import { getTranslations, locale as languages, type Language } from '@/i18n'
import { SITE_URL, absoluteUrl, siteProfile, skillGroups, socialLinks } from '@/site'
import { explorePath, homePath, isExplore, missingPath, privacyPath } from '@/lib/locale'
import { PALETTES } from '@/features/stage/lib/palette'

const TITLE = `${siteProfile.name} - Software Developer, AI & Infrastructure`
const PERSON = absoluteUrl('/#person')
const WEBSITE = absoluteUrl('/#website')

const LOCALES: Record<Language, { locale: string; image: string }> = {
  it: { locale: 'it_IT', image: '/share-it.jpg' },
  en: { locale: 'en_US', image: '/share-en.jpg' },
}

function alternatesOf(pathOf: (lang: Language) => string) {
  return localizedUrls(languages, new URL(SITE_URL), pathOf)
}

/** The page head and sitemap share the same localized routes and Italian default. */
export const alternates = alternatesOf(homePath)
/** Localized addresses of the privacy notice. */
export const privacyAlternates = alternatesOf(privacyPath)
/** Localized addresses of the interactive map. */
export const exploreAlternates = alternatesOf(explorePath)

/** The browser colors its bars like the page. The stage changes this color with each chapter. */
export const themeColors = [
  { media: '(prefers-color-scheme: light)', color: PALETTES.light.home.ground },
  { media: '(prefers-color-scheme: dark)', color: PALETTES.dark.home.ground },
]

/** Use the same localized description for the page, preview and profile. */
export function getHomeHead(lang: Language): PageHead {
  const { locale, image } = LOCALES[lang]
  const { description, imageText } = getTranslations(lang).seo
  const url = alternates[lang]

  return {
    title: TITLE,
    description,
    canonical: url,
    languages: alternates,
    facts: getPersonJsonLd(lang, url, description),
    card: {
      site: siteProfile.name,
      type: 'profile',
      details: { 'profile:first_name': 'Marco', 'profile:last_name': "D'Antonio" },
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
export const getMissingHead = (lang: Language): PageHead => ({ title: titled(getTranslations(lang).missing.title) })

/** Use the privacy notice heading and introduction in search results. */
export function getPrivacyHead(lang: Language): PageHead {
  const { title, sub } = getTranslations(lang).privacy

  return { title: titled(title), description: sub, canonical: privacyAlternates[lang], languages: privacyAlternates }
}

/** Use the localized map title and description for both map routes. */
export function getExploreHead(lang: Language): PageHead {
  const { title, sub } = getTranslations(lang).explore

  return { title: titled(title), description: sub, canonical: exploreAlternates[lang], languages: exploreAlternates }
}

/** Choose the translated head while keeping the original URL of a missing page. */
export function headOf(path: string, lang: Language): PageHead | undefined {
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

function getPersonJsonLd(lang: Language, url: string, description: string) {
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
