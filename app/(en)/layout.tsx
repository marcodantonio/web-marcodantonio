import type { ReactNode } from "react";
import SiteDocument from "@/components/site-document";
import { getLocaleMetadata, siteViewport } from "@/lib/seo";

export const metadata = getLocaleMetadata("en");
export const viewport = siteViewport;

export default function EnglishLayout({ children }: { children: ReactNode }) {
  return <SiteDocument lang="en">{children}</SiteDocument>;
}
