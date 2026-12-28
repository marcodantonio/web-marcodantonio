import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import config from '../../astro.config.ts'

test('Astro uses only local, licensed WOFF2 assets and can preload the Latin face for each style', async () => {
  const { fonts } = config
  assert.ok(fonts.length > 0)
  assert.equal(new Set(fonts.map(({ cssVariable }) => cssVariable)).size, fonts.length)

  for (const { provider, options, cssVariable } of fonts) {
    assert.equal(provider.name, 'local')
    assert.match(cssVariable, /^--site-(display|text)$/u)
    const lastByStyle = new Map()

    for (const { src, style, weight } of options.variants) {
      assert.equal(src.length, 1)
      const [path] = src
      assert.match(path, /^\.\/src\/assets\/fonts\/[\w-]+\/[\w-]+\.woff2$/u)
      assert.ok(weight)
      const asset = await readFile(path)
      assert.equal(asset.toString('ascii', 0, 4), 'wOF2')
      const license = await readFile(path.slice(0, path.lastIndexOf('/') + 1) + 'LICENSE', 'utf8')
      assert.match(license, /SIL OPEN FONT LICENSE/iu)
      lastByStyle.set(style, path)
    }

    assert.ok(lastByStyle.has('normal'))

    for (const file of lastByStyle.values()) {
      assert.match(file, /-latin-(?:standard|wght)-/u)
    }
  }
})
