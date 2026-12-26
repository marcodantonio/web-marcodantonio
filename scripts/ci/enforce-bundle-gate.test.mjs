import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execPath } from 'node:process'
import { test } from 'node:test'

const gate = join(import.meta.dirname, 'enforce-bundle-gate.mjs')
const defaultAssets = '.cloudflare/output/v1/workers/default/assets/_astro'

/** Run the actual CLI against an isolated build, including its working-directory defaults. */
function fixture(t, directory = defaultAssets) {
  const cwd = mkdtempSync(join(tmpdir(), 'bundle-gate-'))
  const assets = join(cwd, directory)
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(assets, { recursive: true })

  function run(...args) {
    const { error, status, stdout, stderr } = spawnSync(execPath, [gate, ...args], {
      cwd,
      encoding: 'utf8',
      timeout: 10_000,
    })
    assert.ifError(error)
    assert.equal((stdout + stderr).includes(cwd), false, 'The working directory must remain private')
    assert.equal(stderr.includes(import.meta.dirname), false, 'The CLI must not print a stack trace')

    return { status, stdout, stderr }
  }

  return { assets, run }
}

test('accepts a nested JS file at the default limit and counts all asset bytes', (t) => {
  const { assets, run } = fixture(t)
  mkdirSync(join(assets, 'chunks'))
  writeFileSync(join(assets, 'chunks', 'main.js'), Buffer.alloc(500_000))
  writeFileSync(join(assets, 'small.js'), 'x')
  writeFileSync(join(assets, 'main.css'), Buffer.alloc(500_001))
  const { status, stdout, stderr } = run()
  assert.equal(status, 0)
  assert.equal(stderr, '')
  assert.match(stdout, /Total asset bytes: 1000002/)
  assert.match(stdout, /Largest JS file: main\.js/)
  assert.match(stdout, /Threshold bytes: 500000/)
  assert.match(stdout, /Bundle gate passed.*2 client JS assets/)
})

test('fails on the first byte over the default limit', (t) => {
  const { assets, run } = fixture(t)
  writeFileSync(join(assets, 'large.js'), Buffer.alloc(500_001))
  const { status, stdout, stderr } = run()
  assert.equal(status, 1)
  assert.doesNotMatch(stdout, /passed/)
  assert.match(stderr, /large\.js.*500001.*500000/)
})

test('supports the AirCheck directory and byte limit and reports the ten largest JS files', (t) => {
  const { assets, run } = fixture(t, 'dist/assets')

  for (let size = 1; size <= 10; size++) {
    writeFileSync(join(assets, `part-${size}.js`), Buffer.alloc(size))
  }

  writeFileSync(join(assets, 'main.js'), Buffer.alloc(800_000))
  const { status, stdout, stderr } = run('--assets-dir', 'dist/assets', '--max-bytes', '800000')
  const rows = stdout.split('\n').filter((line) => /^\d+ /.test(line))
  assert.equal(status, 0)
  assert.equal(stderr, '')
  assert.equal(rows.length, 10)
  assert.equal(rows[0], '800000 main.js')
  assert.equal(rows[9], '2 part-2.js')
  assert.match(stdout, /Threshold bytes: 800000/)
})

test('applies an explicit limit to raw bytes without exposing an absolute directory', (t) => {
  const { assets, run } = fixture(t, 'private assets')
  writeFileSync(join(assets, 'chunk.js'), 'éé')
  const { status, stdout, stderr } = run('--max-bytes=3', `--assets-dir=${assets}`)
  assert.equal(status, 1)
  assert.match(stdout, /Largest JS bytes: 4/)
  assert.match(stderr, /chunk\.js.*4.*3/)
  assert.doesNotMatch(stdout + stderr, /private assets/)
})

test('keeps the default directory when only the byte limit changes', (t) => {
  const { assets, run } = fixture(t)
  writeFileSync(join(assets, 'large.js'), Buffer.alloc(550_000))
  const { status, stdout, stderr } = run('--max-bytes', '580000')
  assert.equal(status, 0)
  assert.equal(stderr, '')
  assert.match(stdout, /Threshold bytes: 580000/)
})

test('prints only filenames even for assets with Windows path separators', (t) => {
  const { assets, run } = fixture(t, 'dist/assets')
  mkdirSync(join(assets, 'private'))
  writeFileSync(join(assets, 'private\\app.js'), 'x')
  const { status, stdout, stderr } = run('--assets-dir', 'dist/assets')
  assert.equal(status, 0)
  assert.equal(stderr, '')
  assert.match(stdout, /Threshold bytes: 500000/)
  assert.doesNotMatch(stdout, /private/)
  assert.match(stdout, /Largest JS file: app\.js/)
})

test('rejects a build without JS even if a source map exists', (t) => {
  const { assets, run } = fixture(t)
  writeFileSync(join(assets, 'file.js.map'), '{}')
  const { status, stderr } = run()
  assert.equal(status, 1)
  assert.match(stderr, /No client JavaScript assets/)
})

test('reports missing directories and non-directory inputs without printing paths', (t) => {
  const { assets, run } = fixture(t)
  writeFileSync(join(assets, 'file.js'), 'x')

  for (const name of ['missing', 'file.js']) {
    const { status, stderr } = run('--assets-dir', join(assets, name))
    assert.equal(status, 1)
    assert.match(stderr, /Cannot read assets directory/)
  }
})

test('fails on an unreadable file even when another JS asset is valid', (t) => {
  const { assets, run } = fixture(t)
  writeFileSync(join(assets, 'valid.js'), 'x')
  symlinkSync(join(assets, 'missing-target'), join(assets, 'broken.js'))
  const { status, stderr } = run()
  assert.equal(status, 1)
  assert.match(stderr, /Cannot inspect asset.*broken\.js/)
  assert.doesNotMatch(stderr, /missing-target/)
})

test('does not count a link to a directory as JavaScript', (t) => {
  const { assets, run } = fixture(t)
  mkdirSync(join(assets, 'empty'))
  symlinkSync(join(assets, 'empty'), join(assets, 'directory.js'), 'dir')
  const { status, stderr } = run()
  assert.equal(status, 1)
  assert.match(stderr, /Expected a regular asset file.*directory\.js/)
})

test('rejects malformed, duplicate and unknown options instead of using defaults', (t) => {
  const { assets, run } = fixture(t)
  const invalid = [
    ['--assets-dir', ' '],
    ['--assets-dir', assets, '--assets-dir', assets],
    ['--max-bytes', '1', '--max-bytes', '2'],
    ['--max-bytes'],
    ['--unknown', assets],
    [assets],
    ...['0', '-1', '1.5', '2e3', '4KB', '9007199254740992'].map((value) => ['--max-bytes', value]),
  ]
  writeFileSync(join(assets, 'valid.js'), 'x')

  for (const args of invalid) {
    const { status, stderr } = run(...args)
    assert.equal(status, 1)
    assert.match(stderr, /Usage: .*--assets-dir.*--max-bytes/)
  }
})
