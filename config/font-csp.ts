import { hash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { AstroIntegration } from 'astro'

/* Astro emits one sheet per family, with its variable after the font faces. */
const fontSheet = /^\s*(?:@font-face\s*\{[^{}]+\}\s*)+:root\s*\{\s*--[\w-]+\s*:\s*[^;{}]+;?\s*\}\s*$/u
const policyLine = /^[ \t]+Content-Security-Policy:[^\r\n]*/gimu
const globalPolicy = /^\/\*\r?\n[ \t]+Content-Security-Policy:[ \t]*default-src 'self'(?=;|$)[^\r\n]*/imu

/** Only the font sheets of Astro may stay inline. Any other inline sheet stops the build. */
async function fontHashes(page: URL) {
  const html = await readFile(fileURLToPath(page.href), 'utf8')

  return Array.from(html.matchAll(/<style(?:\s[^>]*)?>([^<]*)<\/style>/giu), ([, css = '']) => {
    if (!fontSheet.test(css)) {
      throw new Error('Unexpected inline style in ' + page.pathname)
    }

    return `'sha256-${hash('sha256', css, 'base64')}'`
  })
}

/**
 * Permit the inline font sheets of the prerendered pages by hash.
 * A page meta tag cannot grant an exception to the HTTP policy, so the hashes go in `_headers`.
 * The adapter writes that file first. Its other rules stay unchanged.
 */
export const fontCsp: AstroIntegration = {
  name: 'font-csp',
  hooks: {
    'astro:build:done': async ({ dir, assets }) => {
      const pages = Array.from(assets.values())
        .flat()
        .filter(({ pathname }) => pathname.endsWith('.html'))
      const hashes = new Set((await Promise.all(pages.map(fontHashes))).flat())

      if (!hashes.size) {
        throw new Error('The pages have no inline font sheet')
      }

      const style = `style-src 'self' ${Array.from(hashes).sort().join(' ')}`
      const target = fileURLToPath(new URL('_headers', dir).href)
      const headers = await readFile(target, 'utf8')
      const count = headers.match(policyLine)?.length ?? 0

      // A Worker that owns the document policy adds these sources to it.
      if (!count) {
        await writeFile(target, `/*\n  Content-Security-Policy: ${style}\n${headers}`)
        return
      }

      const policy = headers.match(globalPolicy)?.[0]

      if (!policy || count !== 1 || /;\s*style-src\b/iu.test(policy)) {
        throw new Error('Unexpected Content-Security-Policy in _headers')
      }

      await writeFile(
        target,
        headers.replace(policy, () => `${policy}; ${style}`)
      )
    },
  },
}
