import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import SeoJsonLd from "@/components/seo-jsonld";
import SiteContent from "@/components/site-content";
import { LANG_COOKIE, preferredLang } from "@/lib/locale";

export default async function ItalianPage() {
  const chosen = (await cookies()).get(LANG_COOKIE)?.value;

  if (preferredLang(chosen, (await headers()).get("accept-language")) === "en") {
    redirect("/en");
  }

  return (
    <>
      <SeoJsonLd lang="it" />
      <SiteContent />
    </>
  );
}
