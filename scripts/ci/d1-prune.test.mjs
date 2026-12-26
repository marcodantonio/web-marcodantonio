import assert from 'node:assert/strict'
import { existsSync, mkdtempDisposableSync, realpathSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { prune } from './d1-prune.mjs'

test('retention previews owned exports and always preserves the latest backup', (t) => {
  const box = mkdtempDisposableSync(join(realpathSync(tmpdir()), 'retention-'))
  t.after(() => box.remove())
  const target = { production: () => ({ name: 'site' }) }
  const old = Date.now() - 40 * 86400000
  const files = [
    'site-production-' + old + '.sql',
    'site-production-' + (old + 1) + '.sql',
    'other-production-' + old + '.sql',
    'site-staging-' + old + '.sql',
  ]

  for (const name of files) {
    const path = join(box.path, name)
    writeFileSync(path, 'fixture', { mode: 0o600 })
    utimesSync(path, old / 1000, old / 1000)
  }

  symlinkSync(join(box.path, files[2]), join(box.path, 'site-production-' + (old - 1) + '.sql'))
  const args = ['--out-dir', box.path, '--days', '30', '--target', 'production']
  assert.deepEqual(prune(target, args), { eligible: 1, removed: 0 })
  assert.throws(() => prune(target, [...args, '--apply']))
  assert.throws(() => prune(target, [...args, '--days', '1']))
  assert.throws(() =>
    prune(
      target,
      args.map((a) => (a === 'production' ? 'staging' : a))
    )
  )
  assert.throws(() =>
    prune(
      target,
      args.map((a) => (a === '30' ? '0' : a))
    )
  )
  assert.ok(existsSync(join(box.path, files[0])))
  assert.deepEqual(prune(target, [...args, '--apply', '--confirm', 'PRUNE_LOCAL_BACKUPS']), { eligible: 1, removed: 1 })
  assert.deepEqual(
    files.map((name) => existsSync(join(box.path, name))),
    [false, true, true, true]
  )
})
