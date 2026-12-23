"use client";

import { CONSENT_PANEL } from "@/components/consent";
import { useLanguage } from "@/context/language-context";
import { privacyPath } from "@/lib/locale";

export default function Footer() {
  const { lang, t } = useLanguage();

  return (
    <footer data-part="site-footer">
      <p>&copy; {new Date().getFullYear()} Marco D&apos;Antonio<span>, Next.js + Three.js</span></p>
      <nav aria-label={t.privacy.title}>
        {/* A full load: the page may have another root layout. */}
        <a href={privacyPath(lang)}>{t.privacy.link}</a>
        <button type="button" popoverTarget={CONSENT_PANEL}>{t.consent.settings}</button>
      </nav>
    </footer>
  );
}
