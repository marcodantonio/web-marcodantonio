import SiteContent from "@/components/site-content";
import SiteShell from "@/components/site-shell";
import type { Lang } from "@/i18n";
import { homePath } from "@/lib/locale";

export default function HomeIsland({ lang }: { lang: Lang }) {
  return <SiteShell lang={lang} path={homePath(lang)} page={SiteContent} />;
}
