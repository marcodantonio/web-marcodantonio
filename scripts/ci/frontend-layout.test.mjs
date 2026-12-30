import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

function source(path) {
  return readFile(new URL('../../src/' + path, import.meta.url), 'utf8')
}

test('the map, portfolio and missing page share the native shell and recovery controls', async () => {
  for (const entry of ['components/portfolio.astro', 'features/errors/missing-page.astro']) {
    const markup = await source(entry)
    assert.match(markup, /<SiteShell/)
    assert.doesNotMatch(markup, /client:/)
  }

  const shell = await source('layouts/site-shell.astro')
  assert.match(shell, /data-retry/)
  assert.match(shell, /<ConsentPanel/)
  assert.match(shell, /<Header/)
  assert.match(shell, /<Footer/)
})

test('prerendered content is available before the browser attaches controls', async () => {
  const home = await source('features/home/home.astro')
  assert.match(home, /<SocialLinks/)
  assert.match(home, /<Image data-part="portrait"/)
  assert.match(await source('features/explore/explore.astro'), /<HelpContent/)
  const missing = await source('features/errors/missing-content.astro')
  assert.match(missing, /aria-labelledby="missing-title"/)
  assert.match(missing, /<h1 id="missing-title"/)
  assert.match(missing, /href=\{getRelativeLocaleUrl\(lang\)\}/)
})
