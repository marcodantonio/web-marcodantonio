import type { Lang } from "@/i18n";
import { getCvDownloadFilename, getCvSourceUrl } from "@/lib/cv";

/** The newest CV, from the repository that builds it. */
export async function sendCv(lang: Lang): Promise<Response> {
  const upstream = await fetch(getCvSourceUrl(lang), { cache: "no-store" }).catch(() => null);

  // The copy on this site is older, but it is better than an error.
  if (!upstream?.ok || !upstream.body) {
    return new Response(null, { status: 302, headers: { Location: "/MarcoDAntonioCV.pdf" } });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${getCvDownloadFilename(lang)}"`,
      "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
