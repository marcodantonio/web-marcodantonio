import type { Metadata, Viewport } from "next";
import { dictionary, type Lang } from "@/content/i18n";
import { absoluteUrl, SITE_URL, siteProfile, skillGroups, socialLinks } from "@/content/site";
import { explorePath, privacyPath } from "@/lib/locale";
import { PALETTES } from "@/lib/stage/palette";

const TITLE = `${siteProfile.name} - Software Developer, AI & Infrastructure`;
const PERSON = absoluteUrl("/#person");
const WEBSITE = absoluteUrl("/#website");

const LOCALES: Record<Lang, { path: string; locale: string; description: string }> = {
  it: {
    path: "/",
    locale: "it_IT",
    description: "Portfolio di Marco D'Antonio, software developer: sviluppo web, AI, computer vision e infrastrutture. Progetti, percorso e contatti.",
  },
  en: {
    path: "/en",
    locale: "en_US",
    description: "Portfolio of Marco D'Antonio, software developer: web development, AI, computer vision and infrastructure. Projects, timeline and contact.",
  },
};

/** The same page in each language. The first address also serves everybody else. */
export const alternates = { it: absoluteUrl("/"), en: absoluteUrl("/en"), "x-default": absoluteUrl("/") };

/** The browser colors its bars like the page. The stage changes this color with each chapter. */
export const siteViewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: PALETTES.light.home.ground },
    { media: "(prefers-color-scheme: dark)", color: PALETTES.dark.home.ground },
  ],
};

export function getLocaleMetadata(lang: Lang): Metadata {
  const { path, locale, description } = LOCALES[lang];

  return {
    metadataBase: new URL(SITE_URL),
    title: TITLE,
    description,
    applicationName: siteProfile.name,
    authors: [{ name: siteProfile.name, url: SITE_URL }],
    creator: siteProfile.name,
    alternates: { canonical: absoluteUrl(path), languages: alternates },
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    openGraph: {
      type: "profile", firstName: "Marco", lastName: "D'Antonio", url: absoluteUrl(path), siteName: siteProfile.name, title: TITLE, description, locale,
      alternateLocale: Object.values(LOCALES).map((other) => other.locale).filter((other) => other !== locale),
    },
    twitter: { card: "summary_large_image", title: TITLE, description },
  };
}

/** A page that does not exist has no address to share or to index. */
export function getMissingMetadata(lang: Lang): Metadata {
  return { title: `${dictionary[lang].missing.title} - ${siteProfile.name}`, description: null, robots: { index: false }, alternates: null, openGraph: null, twitter: null };
}

const alternatesOf = (pathOf: (lang: Lang) => string) => ({ it: absoluteUrl(pathOf("it")), en: absoluteUrl(pathOf("en")), "x-default": absoluteUrl(pathOf("it")) });

export const privacyAlternates = alternatesOf(privacyPath);
export const exploreAlternates = alternatesOf(explorePath);

/** Metadata of a page that is not the home page. */
const pageMetadata = (title: string, description: string, canonical: string, languages: Record<string, string>): Metadata => ({
  title: `${title} - ${siteProfile.name}`, description, alternates: { canonical, languages }, openGraph: null, twitter: null,
});

export function getPrivacyMetadata(lang: Lang): Metadata {
  const { title, sub } = dictionary[lang].privacy;

  return pageMetadata(title, sub, privacyAlternates[lang], privacyAlternates);
}

export function getExploreMetadata(lang: Lang): Metadata {
  const { title, sub } = dictionary[lang].explore;

  return pageMetadata(title, sub, exploreAlternates[lang], exploreAlternates);
}

export function getPersonJsonLd(lang: Lang) {
  const { path, description } = LOCALES[lang];
  const url = absoluteUrl(path);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": PERSON,
        name: siteProfile.name,
        jobTitle: siteProfile.jobTitle,
        url: absoluteUrl("/"),
        image: absoluteUrl("/portrait.jpg"),
        description,
        email: siteProfile.email,
        sameAs: socialLinks.map((link) => link.href),
        homeLocation: { "@type": "Place", name: siteProfile.location },
        worksFor: { "@type": "Organization", name: "Netsons" },
        alumniOf: { "@type": "CollegeOrUniversity", name: "University of L'Aquila" },
        affiliation: { "@type": "CollegeOrUniversity", name: "Polytechnic University of Turin" },
        knowsLanguage: ["it", "en"],
        knowsAbout: skillGroups.flatMap(({ skills }) => skills),
      },
      { "@type": "WebSite", "@id": WEBSITE, url: absoluteUrl("/"), name: siteProfile.name, inLanguage: ["it", "en"], publisher: { "@id": PERSON } },
      { "@type": "ProfilePage", "@id": `${url}#webpage`, url, name: TITLE, description, inLanguage: lang, isPartOf: { "@id": WEBSITE }, mainEntity: { "@id": PERSON } },
    ],
  };
}
