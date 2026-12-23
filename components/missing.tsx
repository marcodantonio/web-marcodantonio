"use client";

import { ArrowRight } from "lucide-react";
import Scene from "@/components/stage/scene";
import { useLanguage } from "@/context/language-context";
import { homePath } from "@/lib/locale";

/** The 404 page: the last chapter of the site, with its own word. */
export default function Missing() {
  const { lang, t } = useLanguage();

  return (
    <Scene word="404">
      <section data-chapter="contact" aria-labelledby="missing-title">
        <div data-part="sheet" data-side="left">
          <h1 id="missing-title" data-part="title">{t.missing.title}</h1>
          <p data-part="copy" data-size="large">{t.missing.sub}</p>
          {/* A full load: the home page may have another root layout. */}
          <a data-part="action" href={homePath(lang)}>{t.missing.home}<ArrowRight aria-hidden="true" /></a>
        </div>
      </section>
    </Scene>
  );
}
