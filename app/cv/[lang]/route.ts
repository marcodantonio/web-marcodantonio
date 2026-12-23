import { isLang } from "@/content/i18n";
import { getCvDownloadFilename, getCvSourceUrl } from "@/lib/cv";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ lang: string }> }
) {
  const { lang } = await params;

  if (!isLang(lang)) {
    return new Response("Not found", { status: 404 });
  }

  const upstream = await fetch(getCvSourceUrl(lang), { cache: "no-store" }).catch(() => null);

  // The copy on this site is older, but it is better than an error.
  if (!upstream?.ok || !upstream.body) {
    return Response.redirect(new URL("/MarcoDAntonioCV.pdf", request.url), 302);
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
