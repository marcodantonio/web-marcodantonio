import type { Language } from '@/i18n'
import { getCvDownloadFilename, getCvSourceUrl } from '@/lib/cv'

/** The newest CV, from the repository that builds it. */
export async function sendCv(lang: Language): Promise<Response> {
  const upstream = await fetch(getCvSourceUrl(lang), { cache: 'no-store' }).catch(() => null)

  // The copy on this site is older, but it is better than an error.
  if (upstream?.status !== 200 || !upstream.body || upstream.headers.has('Content-Range')) {
    if (upstream?.body) {
      void upstream.body.cancel().catch(() => undefined)
    }

    return new Response(null, { status: 302, headers: { Location: '/MarcoDAntonioCV.pdf' } })
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${getCvDownloadFilename(lang)}"`,
      'Cache-Control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800',
    },
  })
}
