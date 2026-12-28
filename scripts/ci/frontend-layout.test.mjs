import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

function source(path) {
  return readFile(new URL('../../src/' + path, import.meta.url), 'utf8')
}

test('the missing page and normal islands share the layout and its recovery boundary', async () => {
  for (const island of ['missing', 'home', 'explore']) {
    assert.ok((await source('islands/' + island + '.tsx')).includes("from '@/layouts/site-shell'"))
  }

  assert.ok((await source('islands/missing.tsx')).includes("from '@/features/errors/error-page'"))
  const shell = await source('layouts/site-shell.tsx')
  assert.ok(shell.includes("from '@/features/errors/error-boundary'"))
  assert.ok((await source('features/errors/error-boundary.tsx')).includes("from './error-fallback'"))

  for (const part of ['header', 'footer']) {
    assert.ok(shell.includes("from './" + part + "'"))
    assert.ok(await source('layouts/' + part + '.tsx'))
  }
})
