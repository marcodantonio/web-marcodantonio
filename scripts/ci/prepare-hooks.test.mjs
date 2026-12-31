import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { test } from 'node:test'
import { hookDirectory } from './prepare-hooks.mjs'

test('only the repository default or the managed hook directory can be migrated', () => {
  for (const folder of ['', 'site/']) {
    const expected = folder + '.githooks'
    assert.equal(hookDirectory(folder, undefined), expected)
    assert.equal(hookDirectory(folder, folder + '.husky/_'), expected)
    assert.equal(hookDirectory(folder, expected), expected)
    assert.equal(hookDirectory(folder, '/custom/owner-hooks'), undefined)
    assert.equal(hookDirectory(folder, '/dev/null'), undefined)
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
