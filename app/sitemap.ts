import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/content/site";
import { alternates, privacyAlternates } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  return [
    { url: alternates.it, lastModified, alternates: { languages: alternates } },
    { url: alternates.en, lastModified, alternates: { languages: alternates } },
    { url: privacyAlternates.it, lastModified, alternates: { languages: privacyAlternates } },
    { url: privacyAlternates.en, lastModified, alternates: { languages: privacyAlternates } },
    { url: absoluteUrl("/docs/api"), lastModified },
  ];
}
