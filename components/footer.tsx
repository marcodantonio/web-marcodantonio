"use client";

import { ArrowDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { CONSENT_PANEL } from "@/components/consent";
import { useLanguage } from "@/context/language-context";
import { explorePath, homePath, isExplore, privacyPath } from "@/lib/locale";

export default function Footer() {
  const { lang, t } = useLanguage();
  const path = usePathname();
  const atHome = path === homePath(lang);

  // The map fills the window. Its help has the same links.
  if (isExplore(path)) {
    return null;
  }

  return (
    <footer data-part="site-footer">
      <p>&copy; {new Date().getFullYear()} Marco D&apos;Antonio<span>, Next.js + Three.js</span></p>
      {/* A pull on the lower edge of the page does the same. */}
      {atHome && <a href={explorePath(lang)} data-part="drop">{t.explore.enter}<ArrowDown aria-hidden="true" /></a>}
      <nav aria-label={t.privacy.title}>
        {/* A full load: the page may have another root layout. */}
        <a href={privacyPath(lang)}>{t.privacy.link}</a>
        <button type="button" popoverTarget={CONSENT_PANEL}>{t.consent.settings}</button>
      </nav>
    </footer>
  );
}
