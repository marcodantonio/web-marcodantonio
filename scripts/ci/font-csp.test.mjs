/** Check the generated font policy without building the site or contacting a provider. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import config from '../../astro.config.ts'

const sheet = (name) =>
  `\n@font-face{font-family:${name};src:url(/fonts/${name}.woff2)}:root{--site-${name}:${name};}\n`
const cache = '/_astro/*\n  Cache-Control: public, immutable\n'
const headers =
  "/*\n  Content-Security-Policy: default-src 'self'; object-src 'none'\n  X-Frame-Options: DENY\n" + cache
const digest = (css) => `'sha256-${createHash('sha256').update(css).digest('base64')}'`

/** Exercise the registered hook against a private copy of the adapter output. */
async function render(t, pages, policy = headers) {
  const root = await mkdtemp(join(tmpdir(), 'font-csp-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = pathToFileURL(root + '/')
  const target = new URL('_headers', dir)
  await writeFile(target, policy)
  const files = await Promise.all(
    pages.map(async (sheets, index) => {
      const url = new URL(`page-${index}.html`, dir)
      await writeFile(url, `<head>${sheets.map((css) => `<style>${css}</style>`).join('')}</head>`)
      return url
    })
  )
  const assets = new Map([
    ['/[lang]', files],
    ['/robots.txt', [new URL('robots.txt', dir)]],
  ])
  const integration = config.integrations.find(({ name }) => name === 'font-csp')
  await integration.hooks['astro:build:done']({ dir, assets })

  return readFile(target, 'utf8')
}

test('adds each font sheet of every page once and preserves the other headers', async (t) => {
  const [text, display] = [sheet('text'), sheet('display')]
  const hashes = [text, display].map(digest).sort().join(' ')
  const output = await render(t, [[text, display], [display]])
  assert.equal(output, headers.replace("object-src 'none'", `object-src 'none'; style-src 'self' ${hashes}`))
})

test('gives the hashes to the Worker when it owns the document policy', async (t) => {
  const output = await render(t, [[sheet('text')]], cache)
  assert.equal(output, `/*\n  Content-Security-Policy: style-src 'self' ${digest(sheet('text'))}\n${cache}`)
})

test('stops the build on missing fonts or another inline style', async (t) => {
  await assert.rejects(render(t, [[]]), /font sheet/u)
  await assert.rejects(render(t, [[sheet('text') + 'body{color:red}']]), /inline style/u)
  await assert.rejects(render(t, [[sheet('text'), 'body{color:red}']]), /inline style/u)
})

test('rejects a policy that it cannot extend safely', async (t) => {
  const pages = [[sheet('text')]]
  const duplicate = headers.replace(
    '  X-Frame-Options',
    "  Content-Security-Policy: default-src 'none'\n  X-Frame-Options"
  )
  const styles = headers.replace("object-src 'none'", "style-src 'none'")
  for (const policy of [headers.replace('default-src', 'img-src'), duplicate, headers + headers, styles]) {
    await assert.rejects(render(t, pages, policy), /Content-Security-Policy/u)
  }
})
