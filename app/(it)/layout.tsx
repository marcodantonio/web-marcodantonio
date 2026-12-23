import type { ReactNode } from "react";
import SiteDocument from "@/components/site-document";
import { getLocaleMetadata, siteViewport } from "@/lib/seo";

export const metadata = getLocaleMetadata("it");
export const viewport = siteViewport;

export default function ItalianLayout({ children }: { children: ReactNode }) {
  return <SiteDocument lang="it">{children}</SiteDocument>;
}
