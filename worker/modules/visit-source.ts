/** Channels with an optional year. Refresh the SQL with node scripts/ci/visit-source.test.mjs --write. */
export const channels: ReadonlySet<string> = new Set(
  `app blog campaign cv email launch newsletter portfolio qr referral search social
  bing facebook github google instagram linkedin reddit telegram tiktok twitter whatsapp x youtube`.split(/\s+/u)
)

/** Exact public labels and referrer hosts. */
export const fixedSources: ReadonlySet<string> = new Set(
  `direct social/post
  bing.com www.bing.com duckduckgo.com google.com www.google.com google.it www.google.it
  github.com linkedin.com www.linkedin.com instagram.com www.instagram.com l.instagram.com
  facebook.com www.facebook.com l.facebook.com reddit.com www.reddit.com t.co x.com youtube.com www.youtube.com
  marcodantonio.it marcodantonio.com audio.marcodantonio.com`.split(/\s+/u)
)

/** Reduce untrusted attribution to a known public label before storing a batch. */
export function visitSource(value: string): string {
  if (/[^a-zA-Z0-9._ /-]/u.test(value)) {
    return 'other'
  }

  const source = value.trim().toLowerCase()

  if (!source || fixedSources.has(source)) {
    return source
  }

  return channels.has(source.replace(/[-_]20[0-9]{2}$/u, '')) ? source : 'other'
}
