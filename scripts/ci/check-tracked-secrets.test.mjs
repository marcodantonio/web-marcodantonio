import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { scanContent } from './check-tracked-secrets.mjs'

/* The hook's Git state and outgoing object IDs belong to a different repository. */
function fixtureEnvironment() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_') && key !== 'WEB_PUSH_COMMITS')
  )
}

test('reports a tracked credential by category and path without echoing its value', () => {
  const sample = 'x'.repeat(40)
  const source = ['CLOUDFLARE_API_TOKEN', JSON.stringify(sample)].join(' = ')
  const findings = scanContent(source, 'sample.ts')
  assert.deepEqual(findings, [{ name: 'cloudflare-api-token-assignment', path: 'sample.ts' }])
  assert.ok(!JSON.stringify(findings).includes(sample))
})

test('permits a reference to a runtime binding, but still catches a literal beside it', () => {
  const binding = 'read(env.CLOUDFLARE_API_TOKEN)'
  assert.deepEqual(scanContent(binding, 'worker/index.ts'), [])
  const example = [binding, '-----BEGIN ', 'PRIVATE KEY-----'].join('')
  assert.deepEqual(scanContent(example, 'worker/index.ts'), [{ name: 'private-key-block', path: 'worker/index.ts' }])
})

test('checks both the index and working tree from a nested web project, without logging secrets', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tracked-scan-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const cwd = join(root, 'web')
  mkdirSync(cwd)
  const env = fixtureEnvironment()
  const git = (...args) => execFileSync('git', args, { cwd: root, env })
  const scan = () =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'check-tracked-secrets.mjs')], {
      cwd,
      env,
      encoding: 'utf8',
    })
  git('init', '--quiet')
  const outsideWeb = join(root, 'space in filename.ts')
  const insideWeb = join(cwd, 'config.ts')
  const sample = 'z'.repeat(39)
  const assignment = ['CLOUDFLARE_API_TOKEN', sample].join('=')
  writeFileSync(outsideWeb, assignment)
  writeFileSync(insideWeb, 'safe')
  git('add', '--all')
  writeFileSync(outsideWeb, 'safe')
  writeFileSync(insideWeb, assignment)

  const result = scan()
  assert.equal(result.status, 1)
  assert.match(result.stderr, /space in filename\.ts/u)
  assert.match(result.stderr, /web\/config\.ts/u)
  assert.ok(!(result.stderr + result.stdout).includes(sample))

  writeFileSync(insideWeb, 'safe')
  git('add', '--all')
  assert.equal(scan().status, 0)
})

test('catches quoted bindings and provider assignments without logging their values', () => {
  const sample = 'Z8-_!'.repeat(10)

  for (const key of [
    'TURNSTILE_SECRET_KEY',
    'SMTP_PASS',
    'SMTP_PASSWORD',
    'RELAY_TOKEN',
    'SMTP_RELAY_TOKEN',
    'MAIL_INBOX_TOKEN',
    'GOOGLE_CLIENT_SECRET',
    'META_APP_SECRET',
  ]) {
    for (const raw of [JSON.stringify({ [key]: sample }), [key, sample].join('=')]) {
      const results = scanContent(raw, 'config.json')
      assert.deepEqual(results, [{ name: 'service-credential-assignment', path: 'config.json' }])
      assert.ok(!JSON.stringify(results).includes(sample))
    }

    assert.deepEqual(scanContent([key, 'env.' + key].join(': '), 'config.ts'), [])
    const generated = 'crypto.randomUUID()'
    assert.deepEqual(scanContent([key, generated].join(' = '), 'config.ts'), [])
    assert.equal(scanContent([key, JSON.stringify(generated)].join(' = '), 'config.ts').length, 1)
  }

  for (const key of ['CLOUDFLARE_API_TOKEN', 'PAYPAL_SECRET', 'API_KEY']) {
    assert.equal(scanContent(JSON.stringify({ [key]: 'z'.repeat(40) }), 'config.json').length, 1)
  }
})

test('quoted credential values may start on a later line, unlike binding names or empty assignments', () => {
  const sample = 'Z'.repeat(39)

  for (const key of ['CLOUDFLARE_API_TOKEN', 'PAYPAL_CLIENT_SECRET', 'API_KEY', 'SMTP_PASSWORD']) {
    for (const newline of ['\n', '\r\n']) {
      for (const quote of ['"', "'", '`']) {
        const value = quote + sample + quote

        for (const assignment of [key + ' =', JSON.stringify(key) + ':', key + newline + '  =']) {
          const findings = scanContent(assignment + ' ' + newline + '\t' + value, 'config.ts')
          assert.equal(findings.length, 1, key)
          assert.ok(!JSON.stringify(findings).includes(sample))
        }
      }

      const identifier = 'ANOTHER_CONFIGURATION_BINDING_NAME'
      assert.deepEqual(scanContent(key + ' =' + newline + '  ' + identifier, 'config.ts'), [])
      assert.deepEqual(scanContent(key + '=' + newline + identifier + '=', '.dev.vars.sample'), [])
    }
  }
})

test('runtime references stay distinct from quoted strings and explicit Turnstile fixtures', () => {
  for (const key of ['API_KEY', 'PAYPAL_CLIENT_SECRET', 'TURNSTILE_SECRET_KEY']) {
    for (const prefix of ['env.', 'process.env.', 'import.meta.env.']) {
      const identifier = prefix + 'ANOTHER_CONFIGURATION_BINDING_NAME'

      for (const suffix of ['', '.trim()', '!', '?.trim()']) {
        assert.deepEqual(scanContent(key + ': ' + identifier + suffix, 'config.ts'), [])
      }

      assert.equal(scanContent(key + ':\n  ' + JSON.stringify(identifier), 'config.ts').length, 1)
    }
  }

  const demo = ['TURNSTILE_SECRET_KEY', JSON.stringify('1x' + '0'.repeat(31) + 'AA')].join(':\n  ')
  assert.deepEqual(scanContent(demo, 'vitest.config.ts'), [])
  assert.equal(scanContent(demo, 'worker/config.ts').length, 1)
})

function pushFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'push-scan-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const env = fixtureEnvironment()
  const git = (...args) => execFileSync('git', args, { cwd: root, env, encoding: 'utf8' }).trim()
  const file = join(root, 'space in filename.json')
  const scan = (commits) =>
    spawnSync(process.execPath, [join(import.meta.dirname, 'check-tracked-secrets.mjs')], {
      cwd: root,
      env: { ...env, WEB_PUSH_COMMITS: commits },
      encoding: 'utf8',
    })
  git('init', '--quiet')
  git('config', 'user.name', 'Local fixture')
  git('config', 'user.email', 'fixture@example.test')
  git('config', 'core.hooksPath', '/dev/null')
  git('config', 'commit.gpgSign', 'false')
  mkdirSync(join(root, 'web'))
  // Run the real hook in a disposable repository. Intercept both build commands.
  const hook = join(import.meta.dirname, '../../.githooks/pre-push')
  const script = `
    set -e
    exec 3>&1

    make() {
      echo "$1" >&2
    }

    npm() {
      test "$#" -eq 2 && test "$1" = run && test "$2" = verify:local || exit 1
      printenv WEB_PUSH_COMMITS >&3
      prefix=$(git rev-parse --show-prefix) || exit 1
      echo "checked-prefix=$prefix" >&2
    }

    . "$2" >/dev/null
  `
  const push = (lines, destination = 'origin', gitEnv = {}) =>
    spawnSync('sh', ['-c', script, 'pre-push', destination, hook], {
      cwd: root,
      env: { ...env, ...gitEnv },
      encoding: 'utf8',
      input: lines.map((line) => line.join(' ') + '\n').join(''),
    })

  return { root, file, git, scan, push }
}

test('an unpublished index fix cannot conceal a secret in a commit being pushed', (t) => {
  const { file, git, scan, push } = pushFixture(t)
  const sample = 'z'.repeat(41)
  writeFileSync(file, 'initial')
  git('add', '--all')
  git('commit', '--quiet', '-m', 'clean base')
  const base = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/origin/main', base)
  writeFileSync(file, ['CLOUDFLARE_API_TOKEN', sample].join('='))
  git('add', '--all')
  git('commit', '--quiet', '-m', 'synthetic credential')
  const previous = git('rev-parse', 'HEAD')
  writeFileSync(file, 'safe')
  git('add', '--all')
  const staged = scan(previous)

  assert.equal(staged.status, 1)
  assert.match(staged.stderr, /space in filename\.json/u)
  assert.ok(!(staged.stdout + staged.stderr).includes(sample))
  git('commit', '--quiet', '-m', 'remove placeholder')
  const current = git('rev-parse', 'HEAD')
  assert.equal(scan(current).status, 0)
  assert.equal(scan([current, previous].join(' ')).status, 1)
  assert.equal(scan('--help').status, 1)

  const zeros = '0'.repeat(current.length)

  for (const remote of [base, zeros]) {
    const { status, stdout: refs } = push([
      ['refs/heads/work', current, 'refs/heads/work', remote],
      ['(delete)', zeros, 'refs/heads/old', base],
    ])
    assert.equal(status, 0)
    const ids = new Set(refs.trim().split(/\s+/u))

    assert.deepEqual(ids, new Set([current, previous]))
    const rejected = scan(refs)
    assert.equal(rejected.status, 1)
    assert.match(rejected.stderr, /space in filename\.json/u)
    assert.ok(!(rejected.stdout + rejected.stderr).includes(sample))
  }

  git('rm', '--quiet', 'space in filename.json')
  assert.equal(scan(previous).status, 1)
})

test('the index still protects files outside the sparse checkout, even when the outgoing tree matches it', (t) => {
  const { git, root, scan } = pushFixture(t)
  const sample = 'Q'.repeat(37)
  const path = 'native/config file.ts'
  mkdirSync(join(root, 'native'))
  writeFileSync(join(root, path), ['API_KEY', sample].join('='))
  writeFileSync(join(root, 'web/page.ts'), 'safe')
  git('add', '--all')
  const tip = git('commit-tree', git('write-tree'), '-m', 'sparse fixture')
  git('update-ref', 'HEAD', tip)
  git('sparse-checkout', 'set', '--cone', 'web')
  assert.equal(git('ls-files', '-t', '--', path), 'S ' + path)
  assert.equal(git('diff', '--cached', '--name-only', tip), '')

  for (const commits of ['', tip]) {
    const result = scan(commits)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /native\/config file\.ts/u)
    assert.ok(!(result.stdout + result.stderr).includes(sample))
  }
})

test('a merge excludes published history only from the selected remote and keeps the local side', (t) => {
  const { git, file, scan, push } = pushFixture(t)
  const sample = 'Q'.repeat(37)
  const snapshot = (content, ...parents) => {
    writeFileSync(file, content)
    git('add', '--all')

    return git('commit-tree', git('write-tree'), ...parents.flatMap((id) => ['-p', id]), '-m', 'fixture')
  }

  const base = snapshot('base')
  const branch = snapshot('branch', base)
  const historical = snapshot(['API_KEY', sample].join('='), base)
  const main = snapshot('published cleanup', historical)
  const merged = snapshot('merge', branch, main)
  const zeros = '0'.repeat(base.length)
  git('update-ref', 'HEAD', merged)
  git('update-ref', 'refs/remotes/origin/main', main)
  git('update-ref', 'refs/remotes/fork/work', merged)

  for (const remote of [branch, zeros]) {
    const pushed = push([['refs/heads/work', merged, 'refs/heads/work', remote]])
    assert.equal(pushed.status, 0)
    const expected = remote === branch ? [merged] : [merged, branch]
    assert.deepEqual(new Set(pushed.stdout.trim().split(/\s+/u)), new Set(expected))
    assert.equal(scan(pushed.stdout).status, 0)
  }

  const other = push([['refs/heads/work', merged, 'refs/heads/work', branch]], 'another')
  assert.equal(other.status, 0)
  assert.ok(other.stdout.includes(historical))
  assert.equal(scan(other.stdout).status, 1)
})

test('stale tracking refs for pushed destinations cannot hide a local commit behind a clean tip', (t) => {
  const { git, file, scan, push } = pushFixture(t)
  const sample = 'Q'.repeat(37)
  const base = git('commit-tree', git('write-tree'), '-m', 'base')
  writeFileSync(file, ['API_KEY', sample].join('='))
  git('add', '--all')
  const local = git('commit-tree', git('write-tree'), '-p', base, '-m', 'local')
  writeFileSync(file, 'safe')
  git('add', '--all')
  const tip = git('commit-tree', git('write-tree'), '-p', local, '-m', 'cleanup')
  const zeros = '0'.repeat(base.length)
  git('update-ref', 'HEAD', tip)
  git('update-ref', 'refs/remotes/origin/work', local)
  git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/work')
  git('update-ref', 'refs/remotes/fork/main', tip)

  for (const remote of [zeros, base]) {
    const result = push([['refs/heads/work', tip, 'refs/heads/work', remote]])
    assert.equal(result.status, 0)
    assert.ok(result.stdout.includes(local))
    assert.equal(scan(result.stdout).status, 1)
  }

  const mixed = push([
    ['refs/heads/next', tip, 'refs/heads/next', base],
    ['(delete)', zeros, 'refs/heads/work', base],
  ])
  assert.equal(mixed.status, 0)
  assert.ok(mixed.stdout.includes(local))
})

test('unknown object IDs stop the hook before verification, while a deletion needs no local object', (t) => {
  const { git, push } = pushFixture(t)
  const tip = git('commit-tree', git('write-tree'), '-m', 'base')
  const zeros = '0'.repeat(tip.length)
  const missing = 'e'.repeat(tip.length)

  for (const [local, remote] of [
    [tip, missing],
    [missing, zeros],
  ]) {
    const result = push([['refs/heads/work', local, 'refs/heads/work', remote]])
    assert.notEqual(result.status, 0)
    assert.equal(result.stdout, '')
  }

  const deleted = push([['(delete)', zeros, 'refs/heads/work', missing]])
  assert.equal(deleted.status, 0)
  assert.equal(deleted.stdout, '')
})

test('empty assignment lines cannot consume the next binding, and public test keys belong only in fixtures', () => {
  const values = ['META_APP_SECRET=', 'META_SUBSCRIPTION_ID='].join('\n')
  assert.deepEqual(scanContent(values, '.dev.vars.sample'), [])
  const demo = ['TURNSTILE_SECRET_KEY', '1x' + '0'.repeat(31) + 'AA'].join('=')
  assert.deepEqual(scanContent(demo, 'vitest.config.ts'), [])
  assert.equal(scanContent(demo, 'worker/config.ts').length, 1)
  const fixture = 'ALWAYS_PASS_TEST_SECRET'
  const assignment = (value) => ['env.TURNSTILE_SECRET_KEY', value].join(' = ')
  assert.deepEqual(scanContent(assignment(fixture), 'tests/check.test.ts'), [])
  assert.deepEqual(scanContent(assignment(fixture + ','), 'tests/check.test.ts'), [])
  assert.equal(scanContent(assignment(fixture), 'worker/config.ts').length, 1)
  assert.equal(scanContent(assignment(JSON.stringify(fixture)), 'tests/check.test.ts').length, 1)
  assert.equal(scanContent(assignment(fixture + '_OTHER'), 'tests/check.test.ts').length, 1)
  const looksLikeTest = ['SMTP_PASS', 'test-' + 'Z'.repeat(22)].join('=')
  assert.equal(scanContent(looksLikeTest, 'worker/config.ts').length, 1)
})

test('verification requires a clean checkout of the exact outgoing commit', (t) => {
  const { file, git, push } = pushFixture(t)
  writeFileSync(file, 'initial')
  git('add', '--all')
  git('commit', '--quiet', '-m', 'base')
  const base = git('rev-parse', 'HEAD')
  const attempt = () => push([['refs/heads/main', base, 'refs/heads/main', '0'.repeat(base.length)]])
  assert.equal(attempt().status, 0)
  writeFileSync(file, 'edited')
  assert.notEqual(attempt().status, 0)
  git('add', '--all')
  assert.notEqual(attempt().status, 0)
  git('commit', '--quiet', '-m', 'next')
  assert.notEqual(attempt().status, 0)
})

test('checks from a linked worktree still know their own folder', (t) => {
  const { root, file, git, push } = pushFixture(t)
  writeFileSync(file, 'initial')
  git('add', '--all')
  git('commit', '--quiet', '-m', 'base')
  const head = git('rev-parse', 'HEAD')
  // Git sets this variable only for the hooks of a linked worktree.
  const result = push([['refs/heads/main', head, 'refs/heads/main', '0'.repeat(head.length)]], 'origin', {
    GIT_DIR: join(root, '.git'),
  })
  assert.equal(result.status, 0)
  const expected = basename(join(import.meta.dirname, '../..')) === 'web' ? 'web/' : ''
  assert.ok(result.stderr.split('\n').includes('checked-prefix=' + expected))
})

test('native changes already on a fork still need checks on the target branch', (t) => {
  const { root, file, git, push } = pushFixture(t)
  writeFileSync(file, 'initial')
  git('add', '--all')
  git('commit', '--quiet', '-m', 'base')
  const base = git('rev-parse', 'HEAD')
  mkdirSync(join(root, 'app'))
  writeFileSync(join(root, 'app', 'Change.swift'), '// fixture')
  git('add', '--all')
  git('commit', '--quiet', '-m', 'native change')
  const head = git('rev-parse', 'HEAD')
  git('update-ref', 'refs/remotes/fork/other', head)

  for (const remote of [base, '0'.repeat(head.length)]) {
    const result = push([['refs/heads/main', head, 'refs/heads/main', remote]])
    assert.equal(result.status, 0)
    assert.ok(result.stdout.includes(head))
    // Only the web subproject has a native application alongside it.
    if (basename(join(import.meta.dirname, '../..')) === 'web') {
      assert.match(result.stderr, /^test$/mu)
    }
  }
})

test('checks private Worker assignments and fine-grained provider tokens without disclosing values', () => {
  const value = 'a'.repeat(48)

  for (const key of ['JWT_SECRET', 'ATELIER_EDGE_SECRET', 'APPLE_PRIVATE_KEY', 'STRIPE_SECRET_KEY']) {
    const source = JSON.stringify({ [key]: value })
    const findings = scanContent(source, 'settings.json')
    assert.deepEqual(findings, [{ name: 'worker-credential-assignment', path: 'settings.json' }])
    assert.deepEqual(scanContent(key + ' = env.' + key, 'worker.ts'), [])
    assert.deepEqual(scanContent(key + ': bindings.secret()', 'cloudflare.config.ts'), [])
    assert.ok(!JSON.stringify(findings).includes(value))
  }

  const token = ['github', 'pat', value].join('_')
  assert.deepEqual(scanContent(token, 'sample.txt'), [{ name: 'github-personal-access-token', path: 'sample.txt' }])
})
