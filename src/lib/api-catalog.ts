interface CatalogOptions {
  readonly site: URL | undefined
  readonly documents: readonly string[]
  readonly description?: string
  readonly metadata?: Readonly<Record<string, unknown>>
}

/** Resolve public discovery links against the configured site, independent of the request host. */
export function apiCatalogResponse({ site, documents, description, metadata }: CatalogOptions) {
  if (!site || !documents.length) {
    throw new Error('API discovery requires a site URL and a documentation page')
  }

  const address = (path: string) => new URL(path, site).href
  const linkset = [
    {
      anchor: address('/'),
      'service-doc': documents.map((path) => ({ href: address(path), type: 'text/html' })),
      ...(description ? { describedby: [{ href: address(description), type: 'text/plain' }] } : {}),
    },
  ]

  return Response.json({ ...metadata, linkset }, { headers: { 'Content-Type': 'application/linkset+json' } })
}
