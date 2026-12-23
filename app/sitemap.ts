import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/content/site";
import { alternates, exploreAlternates, privacyAlternates } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: alternates.it, lastModified, alternates: { languages: alternates } },
    { url: alternates.en, lastModified, alternates: { languages: alternates } },
    { url: exploreAlternates.it, lastModified, alternates: { languages: exploreAlternates } },
    { url: exploreAlternates.en, lastModified, alternates: { languages: exploreAlternates } },
    { url: privacyAlternates.it, lastModified, alternates: { languages: privacyAlternates } },
    { url: privacyAlternates.en, lastModified, alternates: { languages: privacyAlternates } },
    { url: absoluteUrl("/docs/api"), lastModified },
  ];
}
