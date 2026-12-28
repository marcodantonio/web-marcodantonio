import { readdir, readFile } from 'node:fs/promises'
import { indexApiCatalog } from './validate-api-catalog.mjs'

// Only explicit HTTP references in the REST namespaces. Navigation, OAuth and MCP have separate contracts.
const endpoint =
  /(?:^\s*|`)(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS|TRACE)(?: +|`\s*\|\s*`)(\/(?:api|cv|s|guestbook|webhooks)\/[^\s`?#]*)(?:[?#][^\s`]*)?(?=`|(?: +HTTP\/[\d.]+)?\s*$)/gu

/** Match each explicit Markdown example against the operations documented in OpenAPI. */
export function assertDocumentedEndpoints(routes, source, file) {
  for (const [index, line] of source.split('\n').entries()) {
    for (const [, method, path] of line.matchAll(endpoint)) {
      const template = path.replaceAll(/\/:([A-Za-z0-9_]+)/gu, '/{$1}')

      if (!routes.has(method.toLowerCase() + ' ' + template)) {
        throw new Error(file + ':' + (index + 1) + ' unknown documented operation ' + method + ' ' + path)
      }
    }
  }
}

/** The current guides live directly under docs. Avoid archived specs and historical subdirectories. */
export async function checkDocumentedEndpoints(
  catalog,
  { root = new URL('../../', import.meta.url), readmes = ['README.md'] } = {}
) {
  const guides = await readdir(new URL('docs/', root), { withFileTypes: true })
  const files = [
    ...readmes,
    ...guides.filter((entry) => entry.isFile() && entry.name.endsWith('.md')).map((entry) => 'docs/' + entry.name),
  ]
  const routes = indexApiCatalog(catalog)

  for (const file of files) {
    assertDocumentedEndpoints(routes, await readFile(new URL(file, root), 'utf8'), file)
  }
}
