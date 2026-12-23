"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import Consent from "@/components/consent";
import Descent from "@/components/descent";
import Footer from "@/components/footer";
import Header from "@/components/header";
import ThemeContextProvider from "@/context/theme-context";
import LanguageProvider from "@/context/language-context";
import type { Lang } from "@/content/i18n";
import WebMCPTools from "@/components/webmcp-tools";

const SmoothScroll = dynamic(() => import("@/components/smooth-scroll"), {
  ssr: false,
});
const ToastPortal = dynamic(() => import("react-hot-toast").then((mod) => mod.Toaster), {
  ssr: false,
});

type SiteShellProps = {
  initialLang: Lang;
  translated?: boolean;
  children: React.ReactNode;
};

export default function SiteShell({ initialLang, translated = true, children }: SiteShellProps) {
  const [enhancementsReady, setEnhancementsReady] = useState(false);

  useEffect(() => {
    const ready = () => setEnhancementsReady(true);

    // Safari has no idle callback.
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(ready, 1200);

      return () => clearTimeout(timer);
    }

    const idle = requestIdleCallback(ready);

    return () => cancelIdleCallback(idle);
  }, []);

  return (
    <ThemeContextProvider>
      <LanguageProvider initialLang={initialLang}>
        {enhancementsReady ? <SmoothScroll /> : null}
        <Header translated={translated} />
        {enhancementsReady ? <WebMCPTools /> : null}
        {children}
        <Footer />
        <Descent />
        <Consent />
        {enhancementsReady ? (
          <ToastPortal
            position="bottom-center"
            gutter={12}
            toastOptions={{ duration: 4500 }}
          />
        ) : null}
      </LanguageProvider>
    </ThemeContextProvider>
  );
}
