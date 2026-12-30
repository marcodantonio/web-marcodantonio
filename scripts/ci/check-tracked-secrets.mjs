import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

// Only a quoted literal may continue on another line. Keep unquoted runtime
// references distinct from strings that happen to contain the same text.
/** @param {RegExp} key @param {RegExp} value */
function assignment(key, value) {
  const separator =
    /["'`]?\s*[:=](?:\s*["'`]|[ \t]*(?!(?:env|process\.env|import\.meta\.env)\.[a-zA-Z_$][\w$]*(?=[\s,;)}\].!?]|$)|crypto\.randomUUID\(\)))/u

  return new RegExp(key.source + separator.source + value.source, key.flags)
}

const SECRET_PATTERNS = [
  {
    name: 'private-key-block',
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
  },
  {
    name: 'stripe-secret',
    pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{20,}\b/u,
  },
  {
    name: 'stripe-webhook-secret',
    pattern: /\bwhsec_[A-Za-z0-9]{20,}\b/u,
  },
  {
    name: 'cloudflare-api-token-assignment',
    pattern: assignment(
      /\bCLOUDFLARE_API_TOKEN/iu,
      /(?!\$\{\{|<|your[_-]?|example|test|mock|placeholder)[A-Za-z0-9_-]{30,}/u
    ),
  },
  {
    name: 'github-personal-access-token',
    pattern: /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{30,}\b/u,
  },
  {
    name: 'paypal-secret-assignment',
    pattern: assignment(
      /\bPAYPAL_(?:CLIENT_)?SECRET/iu,
      /(?!\$\{\{|<|your[_-]?|example|test|mock|placeholder)[A-Za-z0-9_./+=-]{20,}/u
    ),
  },
  {
    name: 'api-key-assignment',
    pattern: assignment(
      /\b(?:API_KEY|[A-Z][A-Z0-9]{1,30}_(?:API_KEY|ACCESS_TOKEN))/u,
      /(?!\$\{\{|<|your[_-]?|example|test|mock|placeholder)[A-Za-z0-9_./+=-]{24,}/u
    ),
  },
  {
    name: 'service-credential-assignment',
    pattern: assignment(
      /\b(?:TURNSTILE_SECRET_KEY|SMTP_PASS(?:WORD)?|(?:SMTP_)?RELAY_TOKEN|MAIL_INBOX_TOKEN|(?:GOOGLE|APPLE|META|FACEBOOK)_(?:APP|CLIENT)_SECRET)/iu,
      /(?!\$|<)[^\s"',`<>;$(){}]{16,}/u
    ),
  },
  {
    name: 'worker-credential-assignment',
    pattern: assignment(
      /\b(?:JWT_SECRET|ATELIER_EDGE_SECRET|APPLE_PRIVATE_KEY|STRIPE_SECRET_KEY)/iu,
      /(?!\$|<)[A-Za-z0-9_./+=-]{32,}/u
    ),
  },
  {
    name: 'encryption-key-literal',
    pattern:
      /(?:ENCRYPTION_KEY_B64|ENCRYPTION_KEY|encryption[_-]?key)[^\n]{0,80}(?:=|:)\s*["'`]?[A-Za-z0-9+/]{32,}={0,2}["'`]?/iu,
  },
  {
    name: 'secret-put-literal',
    pattern: /(?:echo|printf)\s+["'`][A-Za-z0-9+/]{32,}={0,2}["'`]\s*\|[^\n]*\bsecret\s+put\b/iu,
  },
]

const ALLOWLIST = [
  // The documented Turnstile dummy keys are useful only in test environments.
  {
    path: /^(?:tests\/|vitest\.config\.ts$)/u,
    pattern: /\bTURNSTILE_SECRET_KEY["'`]?\s*[:=]\s*(?:["'`]?[123]x0{31}AA|ALWAYS_PASS_TEST_SECRET)$/u,
  },
  // Short, visibly synthetic provider values used only by unit tests.
  { path: /^tests\//u, pattern: /\b(?:sk|rk)_(?:live|test)_(?:x|test|placeholder)\b/iu },
  { path: /^tests\//u, pattern: /\bwhsec_(?:x|test|placeholder)\b/iu },
  { path: /^tests\//u, pattern: /\bgh[porusr]_test\b/iu },
  {
    path: /^tests\//u,
    pattern: /\b(?:global-secret(?:-must-not-be-used)?|openai-key)\b/iu,
  },
]

/** @param {string} path @param {string} match */
function isAllowed(path, match) {
  return ALLOWLIST.some((entry) => entry.path.test(path) && entry.pattern.test(match))
}

/** Return only the finding category and path. Matched values must never enter logs. @param {string} content @param {string} path */
export function scanContent(content, path) {
  const findings = []

  for (const { name, pattern } of SECRET_PATTERNS) {
    const globalPattern = new RegExp(pattern.source, `${pattern.flags}g`)
    const hasDisallowedMatch = [...content.matchAll(globalPattern)].some((match) => !isAllowed(path, match[0]))

    if (hasDisallowedMatch) {
      findings.push({ name, path })
    }
  }

  return findings
}

function scanRepository() {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trimEnd()
  /** @param {...string} args */
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  /** @param {...string} flags */
  const paths = (...flags) =>
    git('ls-files', '-z', ...flags)
      .split('\0')
      .filter(Boolean)
  const modified = new Set(paths('--modified'))
  const findings = new Map()
  /** @param {string} content @param {string} path */
  const scan = (content, path) => {
    for (const finding of scanContent(content, path)) {
      findings.set(finding.name + ':' + path, finding)
    }
  }

  for (const entry of paths('--cached', '-v')) {
    const path = entry.slice(2)
    const absolute = resolve(root, path)

    // Only ordinary cached entries (H) can rely on the worktree copy. Git omits
    // skip-worktree and assume-unchanged paths from the modified list.
    if (entry[0] !== 'H' || modified.has(path)) {
      scan(git('cat-file', 'blob', ':' + path), path)
    }

    // Never follow a tracked link into an unrelated directory or a private file.
    if (lstatSync(absolute, { throwIfNoEntry: false })?.isFile() && realpathSync(absolute) === absolute) {
      scan(readFileSync(absolute, 'utf8'), path)
    }
  }

  // The scanned index may already contain a fix missing from an outgoing commit.
  const commits = new Set((process.env.WEB_PUSH_COMMITS ?? '').split(/\s+/u).filter(Boolean))

  for (const commit of commits) {
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(commit)) {
      throw new Error('Invalid object ID received by the pre-push hook')
    }

    const changed = git('diff', '--cached', '--no-renames', '--name-only', '--diff-filter=DMT', '-z', commit, '--')

    for (const path of changed.split('\0').filter(Boolean)) {
      scan(git('cat-file', 'blob', commit + ':' + path), path)
    }
  }

  return [...findings.values()]
}

if (import.meta.main) {
  const findings = scanRepository()

  if (findings.length > 0) {
    console.error('Tracked secret-like material detected:')

    for (const finding of findings) {
      console.error(`- ${finding.path} (${finding.name})`)
    }

    process.exitCode = 1
  } else {
    console.log('Tracked secret scan passed.')
  }
}
