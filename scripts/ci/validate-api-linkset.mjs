import assert from 'node:assert/strict'
import { catalogPath } from './validate-api-catalog.mjs'

/** Require canonical absolute links on the configured site before comparing paths. */
export function localPath(href, site) {
  const { pathname } = new URL(href)
  assert.equal(href, site.origin + pathname, 'Expected a canonical local URL')

  return catalogPath(pathname)
}

/** Check the discovery response against the site's documentation pages. */
export async function validateApiLinkset(response, site, documents, description) {
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/linkset+json', 'Expected a linkset response')
  const catalog = await response.json()
  assert.ok(Array.isArray(catalog.linkset) && catalog.linkset.length === 1, 'Expected a single linkset anchor')
  const [links] = catalog.linkset
  assert.equal(links.anchor, site.origin + '/', 'Unexpected linkset anchor')

  const docs = links['service-doc']
  assert.ok(Array.isArray(docs) && docs.length > 0, 'Missing service-doc links')
  const paths = docs.map(({ href, type }) => {
    assert.equal(type, 'text/html')

    return localPath(href, site)
  })
  assert.equal(new Set(paths).size, paths.length, 'Duplicate service-doc link')
  assert.deepEqual(paths.sort(), [...documents].sort(), 'Unexpected service-doc links')
  assert.deepEqual(
    links.describedby,
    description ? [{ href: site.origin + description, type: 'text/plain' }] : undefined,
    'Unexpected describedby links'
  )

  return catalog
}
