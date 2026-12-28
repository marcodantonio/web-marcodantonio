import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

test('the Cloudflare adapter owns hashed asset lifetimes and public files keep their own rules', async () => {
  const headers = await readFile(new URL('../../public/_headers', import.meta.url), 'utf8')
  assert.doesNotMatch(headers, /^\/_astro\/\*/mu)
  assert.match(headers, /^\/portrait\*\r?\n +Cache-Control: public, max-age=604800$/mu)
  assert.match(headers, /frame-ancestors 'none'/u)
})
