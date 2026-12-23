import type { ReactNode } from "react";
import SiteDocument from "@/components/site-document";
import { siteViewport } from "@/lib/seo";

export const viewport = siteViewport;

export default function DocsLayout({ children }: { children: ReactNode }) {
  return <SiteDocument lang="en" translated={false}>{children}</SiteDocument>;
}
