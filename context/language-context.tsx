"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { dictionary, type Lang } from "@/content/i18n";
import { decodeChange } from "@/lib/decode";
import { explorePath, homePath, LANG_COOKIE, privacyPath } from "@/lib/locale";

type LanguageContextType = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (typeof dictionary)[Lang];
};

const LanguageContext = createContext<LanguageContextType | null>(null);

type LanguageProviderProps = {
  children: React.ReactNode;
  initialLang: Lang;
};

export default function LanguageProvider({ children, initialLang }: LanguageProviderProps) {
  // The address decides the first language. After that, the switch in the header does.
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = (next: Lang) => {
    if (next === lang) {
      return;
    }

    decodeChange(() => flushSync(() => setLangState(next)), JSON.stringify(dictionary[lang]), JSON.stringify(dictionary[next]));
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;

    const { pathname, search, hash } = window.location;

    const path = [homePath, explorePath, privacyPath].find((pathOf) => pathOf(lang) === pathname);

    if (!path) {
      return;
    }

    // Both locales render the same page, so only the address changes. A route
    // change would remount the 3D stage and lose the scroll position.
    window.history.replaceState(null, "", `${path(next)}${search}${hash}`);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t: dictionary[lang] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);

  if (ctx === null) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }

  return ctx;
}
