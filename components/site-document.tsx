import "@fontsource-variable/anybody/standard.css";
import "@fontsource-variable/instrument-sans/index.css";
import "@/app/reset.css";
import "@/app/site.css";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import SiteShell from "@/components/site-shell";
import type { Lang } from "@/content/i18n";
import { THEME_SCRIPT } from "@/lib/theme";

type SiteDocumentProps = { lang: Lang; /** False on a page that exists in one language. */ translated?: boolean; children: ReactNode };

/** The two fonts of the first screen. The browser asks for them before it has read the styles. */
const FONTS = [
  new URL("@fontsource-variable/anybody/files/anybody-latin-standard-normal.woff2", import.meta.url),
  new URL("@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2", import.meta.url),
];

/** The document of every page. Each language has its own root layout, so the HTML declares the right one. */
export default function SiteDocument({ lang, translated, children }: SiteDocumentProps) {
  FONTS.forEach(({ pathname }) => preload(pathname, { as: "font", type: "font/woff2", crossOrigin: "anonymous" }));

  return (
    <html lang={lang} className="dark" suppressHydrationWarning>
      {/* This is the root layout of the App Router, shared by the languages. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <SiteShell initialLang={lang} translated={translated}>{children}</SiteShell>
      </body>
    </html>
  );
}
