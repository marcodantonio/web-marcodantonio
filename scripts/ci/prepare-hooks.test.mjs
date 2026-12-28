import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { test } from 'node:test'
import { hookDirectory } from './prepare-hooks.mjs'

test('only the repository default or the managed hook directory can be migrated', () => {
  for (const [site, prefix] of [
    ['web', 'web/'],
    ['portfolio', ''],
    ['aircheck-saas', ''],
    ['ameliepetrillo', ''],
  ]) {
    const expected = prefix + '.githooks'
    assert.equal(hookDirectory(site, undefined), expected)
    assert.equal(hookDirectory(site, prefix + '.husky/_'), expected)
    assert.equal(hookDirectory(site, expected), expected)
    assert.equal(hookDirectory(site, '/custom/owner-hooks'), undefined)
    assert.equal(hookDirectory(site, '/dev/null'), undefined)
  }
})

test('commit and push checks are executable directly by Git', async () => {
  for (const name of ['commit-msg', 'pre-push']) {
    const file = new URL('../../.githooks/' + name, import.meta.url)
    await access(file, constants.X_OK)
    const source = await readFile(file, 'utf8')
    assert.match(source, /^#!\/bin\/sh\nset -e\n/u)
  }
})
