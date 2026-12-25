import Explore from "@/components/explore/explore";
import SiteShell from "@/components/site-shell";
import type { Lang } from "@/i18n";
import { explorePath } from "@/lib/locale";

export default function ExploreIsland({ lang }: { lang: Lang }) {
  return <SiteShell lang={lang} path={explorePath(lang)} page={Explore} />;
}
