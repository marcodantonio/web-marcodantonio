import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, relative, resolve, sep } from 'node:path'
import process from 'node:process'

const { name, scripts = {} } = JSON.parse(readFileSync('package.json', 'utf8'))
const audio = name === 'web'
const root = realpathSync(audio ? '..' : '.')
const engineering = [
  'ENGINEERING_RULES',
  'REPO_MAP',
  'AI_WORKFLOW',
  'AI_ORCHESTRATION_STANDARD',
  'PROJECT_STATUS',
  'REMAINING_WORK',
  'DEPLOYMENT',
  'FUNCTIONAL_SCOPE',
]
const profiles = new Map([
  ['ameliepetrillo', [...engineering, 'REPO_AUDIT']],
  ['aircheck-saas', [...engineering, 'README', 'QA_CHECKLIST']],
  ['portfolio', ['INDEX', 'CODEBASE', 'QUICK-START', 'DESIGN-SYSTEM', 'COMPONENTS', 'ANIMATION-GUIDE', 'WORKLOG']],
  ['web', ['TESTING', 'WORKFLOWS', 'ARCHITECTURE']],
])
const docs = audio ? '../docs' : 'docs'
const guides = new Set(['README.md', ...(audio ? ['DESIGN.md', '../README.md', '../AGENTS.md'] : ['AGENTS.md'])])

for (const source of profiles.get(name) ?? []) {
  guides.add(`${docs}/${source}.md`)
}

/** @param {string} directory */
function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`

    if (entry.isDirectory() && !['archive', 'superpowers', 'adr'].includes(entry.name)) {
      collect(path)
    }

    if (entry.isFile() && entry.name.endsWith('.md')) {
      guides.add(path)
    }
  }
}

if (!audio && statSync(docs, { throwIfNoEntry: false })?.isDirectory()) {
  collect(docs)
}

/** @param {string} path */
function local(path) {
  const relativePath = relative(root, resolve(path))

  if (relativePath === '..' || relativePath.startsWith('..' + sep)) {
    return false
  }

  const stat = statSync(path, { throwIfNoEntry: false })

  if (!stat || !(stat.isFile() || stat.isDirectory())) {
    return false
  }

  const part = relative(root, realpathSync(path))

  return part !== '..' && !part.startsWith('..' + sep)
}

/** Hide Markdown examples but retain shell commands and original line numbers.
 * @param {string} text
 */
function lines(text) {
  let fence = ''
  let shell = false

  return text
    .replace(/<!--[\s\S]*?-->/gu, (comment) => comment.replace(/[^\n]/gu, ' '))
    .split(/\r?\n/u)
    .map((line) => {
      if (fence) {
        const trimmed = line.trim()

        if (trimmed.startsWith(fence) && [...trimmed].every((char) => char === fence[0])) {
          fence = ''

          return ['', '']
        }

        return ['', shell ? line.replace(/(?:^|\s)#.*$/u, '') : '']
      }

      const start = /^\s*(`{3,}|~{3,})\s*(\S*)/u.exec(line)

      if (start) {
        fence = start[1]
        shell = /^(?:sh|bash|zsh|shell|console|powershell)?$/iu.test(start[2])

        return ['', '']
      }

      return [line.replace(/`+[^\x60]*`+/gu, ''), line]
    })
}

/** @param {string} text */
function anchors(text) {
  const ids = new Set()
  const rows = lines(text)

  for (const [index, [plain, raw]] of rows.entries()) {
    for (const match of plain.matchAll(/<[a-z][^>]*?\s(?:id|name)=["']([^"']+)["']/giu)) {
      ids.add(match[1])
    }

    const heading = /^ {0,3}#{1,6}\s+(.+)/u.exec(raw)?.[1]
    const title = heading ?? (/^ {0,3}(?:=+|-+)\s*$/u.test(rows[index + 1]?.[0] ?? '') ? raw : '')

    if (!title) {
      continue
    }

    const slug = title
      .replace(/\[([^\]]+)\]\([^)]+\)/gu, '$1')
      .replace(/<[^>]*>/gu, '')
      .replace(/\s+#+\s*$/u, '')
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '')
      .replaceAll(' ', '-')
    let id = slug
    let suffix = 0

    while (ids.has(id)) {
      id = slug + '-' + ++suffix
    }

    ids.add(id)
  }

  return ids
}

/** @type {Map<string, Set<string>>} */
const cache = new Map()

/** @param {string} file @param {string} href */
function broken(file, href) {
  if (/^(?:[a-z][\w+.-]*:|\/)/iu.test(href)) {
    return false
  }

  const [url, fragment] = href.split('#')
  const path = url.split('?')[0]
  let target
  let id

  try {
    target = path ? resolve(dirname(file), decodeURIComponent(path)) : resolve(file)
    id = decodeURIComponent(fragment ?? '')
  } catch {
    return true
  }

  if (target.includes('\0') || !local(target)) {
    return true
  }

  if (!id || !/\.md$/iu.test(target) || !statSync(target).isFile()) {
    return false
  }

  if (!cache.has(target)) {
    cache.set(target, anchors(readFileSync(target, 'utf8')))
  }

  return !cache.get(target)?.has(id)
}

let count = 0

/** @param {string} message */
function fail(message) {
  console.error(message)
  process.exitCode = 1
}

for (const file of [...guides].sort()) {
  const text = local(file) && statSync(file).isFile() ? readFileSync(file, 'utf8') : ''

  if (!text.trim()) {
    fail(`${file}: missing or empty documentation source`)
    continue
  }

  // Historical evidence records commands that existed at the time of the audit.
  const history = /^(?:AUDIT_.*|REPO_AUDIT|PROJECT_STATUS|HISTORY|WORKLOG|LUMOS_LAYOUT_REVIEW)\.md$/u.test(
    basename(file)
  )

  for (const [index, [plain, raw]] of lines(text).entries()) {
    const location = `${file}:${index + 1}`

    if (!history) {
      for (const match of raw.matchAll(
        /\bnpm\s+(?:(?:--silent|-s|--quiet)\s+)*run(?:-script)?\s+(?:(?:--silent|-s|--quiet)\s+)*['"]?([\w@][\w:@./-]*)/gu
      )) {
        const key = match[1].replace(/\.$/u, '')

        if (!Object.hasOwn(scripts, key) || typeof scripts[key] !== 'string' || !scripts[key].trim()) {
          fail(`${location}: unknown npm run ${key}`)
        }
      }
    }

    for (const match of plain.matchAll(
      /(?:\]\(\s*|^ {0,3}\[[^\]]+\]:\s*)(?:<([^>]+)>|((?:[^\s()]|\([^\s()]*\))+))/gu
    )) {
      const href = match[1] ?? match[2]

      if (broken(file, href)) {
        fail(`${location}: broken local link ${href}`)
      }
    }
  }

  count++
}

if (!process.exitCode) {
  console.log(`Checked ${count} documentation sources for ${name}.`)
}
