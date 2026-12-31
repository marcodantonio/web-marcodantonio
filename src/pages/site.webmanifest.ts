import { PALETTES } from '@/features/stage/lib/palette'
import { siteProfile } from '@/site'

/** Build this endpoint with the static site. */
export const prerender = true

/** Serve the install metadata from the site configuration. */
export function GET() {
  const { ground } = PALETTES.light.home

  return Response.json({
    name: siteProfile.name,
    short_name: 'MD',
    description: siteProfile.focus,
    start_url: '/',
    display: 'browser',
    background_color: ground,
    theme_color: ground,
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  })
}
