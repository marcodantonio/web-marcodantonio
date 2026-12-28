import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const repository = 'marcodantonio/curriculum'
const revisions = `https://api.github.com/repos/${repository}/commits?sha=main&path=dist/single-column/cv-en.pdf&per_page=1`
const outputPath = join(import.meta.dirname, '..', 'worker', 'modules', 'cv-text.ts')
const exportPrefix =
  '/** Professional CV text for PersonAI, generated from the published English curriculum. */\nexport const generatedCvText = '

/** Strip phone numbers and pagination before the CV enters the public knowledge module. */
export function normalizeCvText(text) {
  const cleaned = text
    .replaceAll(/[\u2018\u2019]/gu, "'")
    .replaceAll(/[\u201c\u201d]/gu, '"')
    .replaceAll(/\b(program)me(s?)\b/giu, '$1$2')
    .replaceAll(/\s*\|?\s*\+\d[\d .()-]{7,}\d/gu, '')
    .replaceAll('\r\n', '\n')
    .replaceAll(/^[ \t]*--[ \t]*\d+[ \t]+of[ \t]+\d+[ \t]*--[ \t]*$/gimu, '')
    .replaceAll(/[ \t]+\n/gu, '\n')
    .replaceAll(/\n{3,}/gu, '\n\n')
    .replaceAll(/[ \t]{2,}/gu, ' ')
    .trim()

  if (!cleaned) {
    throw new Error('CV contains no usable text')
  }

  return cleaned
}

/** Accept only complete records from the curriculum's versioned English modules. */
function records(source, command, arity) {
  const input = source.trim().replaceAll(/\\(?:emph|textbf)\{([^{}]*)\}/gu, '$1')
  const record = /\\([a-zA-Z]+)((?:\s*\{[^{}]*\})+)\s*/uy
  const rows = []

  do {
    const match = record.exec(input)

    if (match?.[1] !== command) {
      throw new Error(`Invalid CV record, expected ${command}`)
    }

    const fields = Array.from(match[2].matchAll(/\{([^{}]*)\}/gu), (field) => field[1].trim())

    if (fields.length !== arity) {
      throw new Error(`Invalid CV fields for ${command}`)
    }

    rows.push(fields)
  } while (record.lastIndex < input.length)

  return rows
}

function definitions(source) {
  const rows = records(source, 'newcommand', 2)
  const values = new Map(rows)

  if (values.size !== rows.length) {
    throw new Error('Duplicate CV definition')
  }

  return values
}

function plain(value) {
  if (!value || /[\\%{}]|\uFFFD/u.test(value)) {
    throw new Error('Missing or unsupported CV text')
  }

  return normalizeCvText(value.replaceAll('--', '-').replaceAll('~', ' ').replaceAll(/\s+/gu, ' '))
}

function experienceEntry([company, role, period, , stack, list]) {
  const [prefix, ...items] = list.split(/\\item\s+/u)

  if (prefix || !items.length) {
    throw new Error('Invalid CV experience list')
  }

  return [
    [company, role, period].map(plain).join(' | '),
    ...items.map((item) => `- ${plain(item)}`),
    `Stack: ${plain(stack)}`,
  ].join('\n')
}

/** Inspect a copy so date ranges in the CV are never rewritten as phone numbers. */
function hasContactDetails(text) {
  const links = /@|\b(?:https?:\/\/|www\.|mailto:|tel:|sms:|[\p{L}\d-]+\.(?!js\b|ts\b)[a-z]{2,}\b)/iu
  const dates = /\b(?:(?:19|20)\d{2}(?:[./-]\d{1,2}){1,2}|(?:\d{1,2}[./-]){1,2}(?:19|20)\d{2})\b/gu
  const years = /\b(?:19|20)\d{2}[ \t]*-[ \t]*(?:19|20)\d{2}\b/gu
  const numbers = text.replaceAll(dates, 'date').replaceAll(years, 'years')

  return links.test(text) || /\d(?:[ ().-]*\d){8}/u.test(numbers)
}

/** Require the same two-line professional header in fresh and offline knowledge. */
function verifyKnowledge(text) {
  if (
    typeof text !== 'string' ||
    normalizeCvText(text) !== text ||
    /[\\\uFFFD]/u.test(text) ||
    hasContactDetails(text)
  ) {
    throw new Error('Invalid or unredacted CV knowledge')
  }

  if (!/^[^\n|]+\n[^\n|]+\n\nWork Experience\n/u.test(text) || /\b\d+\s+years old\b/iu.test(text.split('\n', 1)[0])) {
    throw new Error('Invalid CV header')
  }

  const lines = text.split('\n').filter(Boolean)
  const work = lines.indexOf('Work Experience')
  const education = lines.indexOf('Education')
  const projects = lines.indexOf('Personal Projects and Infrastructure')
  const activities = lines.indexOf('Competitive Sport')
  const skills = lines.findIndex((line) => line.startsWith('Soft skills: '))
  const languages = lines.findIndex((line) => line.startsWith('Languages: '))

  if (
    work !== 2 ||
    !lines.slice(work + 1, education).some((line) => line.startsWith('Stack: ')) ||
    education < work + 4 ||
    projects < education + 3 ||
    activities < projects + 3 ||
    skills < activities + 3 ||
    languages <= skills ||
    languages === lines.length - 1
  ) {
    throw new Error('Incomplete English CV knowledge')
  }

  return text
}

// Only the English modules printed by themes/single-column/components.tex.
// The site profile supplies contact details. Never fetch the personal data file.
const readers = {
  meta(source) {
    const meta = definitions(source.replace('· \\CVAge{} years old', ''))

    return [plain(meta.get('\\CVHeadline')), plain(meta.get('\\CVTopSummary'))].join('\n')
  },

  labels(source) {
    const labels = definitions(source)

    return ['WorkExperience', 'Education', 'ProjectsFull', 'ActivitiesFull'].map((key) =>
      plain(labels.get(`\\Label${key}`))
    )
  },

  experience: (source) => records(source, 'ExperienceItem', 6).map(experienceEntry),
  education: (source) =>
    records(source, 'EducationItem', 4).map(
      ([degree, school, period, details]) => `${[degree, school, period].map(plain).join(' | ')}\n${plain(details)}`
    ),
  projects: (source) =>
    records(source, 'ProjectItem', 4).map(
      ([name, scope, details]) => `${plain(name)} | ${plain(scope)}\n${plain(details)}`
    ),
  activities: (source) =>
    records(source, 'ActivityItem', 3).map(([name, details]) => `${plain(name)}\n${plain(details)}`),
  'other-info': (source) =>
    records(source.replaceAll(/\\vspace\{\d+pt\}/gu, ''), 'InfoLine', 2)
      .map(([key, value]) => `${plain(key)}: ${plain(value)}`)
      .join('\n'),
  legal: (source) => records(source, 'LegalNote', 1).map(([note]) => plain(note)),
}

const modules = Object.keys(readers)

export function extractCvText(files) {
  if (
    Object.keys(files).length !== modules.length ||
    modules.some((name) => !Object.hasOwn(files, name) || typeof files[name] !== 'string')
  ) {
    throw new Error('Unexpected CV source set')
  }

  const [work, education, projects, activities] = readers.labels(files.labels)
  const section = (label, entries) => `${label}\n${entries.join('\n\n')}`
  const sections = [
    readers.meta(files.meta),
    section(work, readers.experience(files.experience)),
    section(education, readers.education(files.education)),
    section(projects, readers.projects(files.projects)),
    section(activities, readers.activities(files.activities)),
    readers['other-info'](files['other-info']),
    ...readers.legal(files.legal),
  ]

  return verifyKnowledge(normalizeCvText(sections.join('\n\n')))
}

class CvUnavailable extends Error {}

const networkErrors = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'ENETDOWN',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
])

async function fetchSource(url) {
  try {
    const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000) })
    const { status, headers } = response
    const limited =
      status === 429 ||
      (status === 403 &&
        (headers.get('x-ratelimit-remaining') === '0' ||
          headers.has('retry-after') ||
          /(?:api|secondary) rate limit/iu.test(await response.text())))

    if (limited || status === 408 || status >= 500) {
      throw new CvUnavailable(`GitHub HTTP ${status}${limited ? ' (rate limit)' : ''}`)
    }

    if (status !== 200) {
      throw new Error(`CV source request failed with ${status}`)
    }

    return await response.text()
  } catch (error) {
    if (
      error.name === 'TimeoutError' ||
      networkErrors.has(error.cause?.code ?? error.code) ||
      (error instanceof TypeError && !error.cause && error.message === 'fetch failed')
    ) {
      throw new CvUnavailable('network error or timeout')
    }

    throw error
  }
}

/** Pin every module to the last commit publishing the English PDF, excluding later drafts. */
async function publishedKnowledge() {
  const commits = JSON.parse(await fetchSource(revisions))
  const sha = Array.isArray(commits) && commits.length === 1 && commits[0]?.sha

  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/u.test(sha)) {
    throw new Error('Missing published CV revision')
  }

  const base = `https://raw.githubusercontent.com/${repository}/${sha}/content/lang/en`
  const results = await Promise.allSettled(modules.map((name) => fetchSource(`${base}/${name}.tex`)))
  const errors = results.filter((result) => result.status === 'rejected')

  if (errors.length) {
    // Validate the available records even if a different request timed out.
    for (const [i, result] of results.entries()) {
      if (result.status === 'fulfilled') {
        readers[modules[i]](result.value)
      }
    }

    throw (errors.find((error) => !(error.reason instanceof CvUnavailable)) ?? errors[0]).reason
  }

  const files = Object.fromEntries(modules.map((name, i) => [name, results[i].value]))

  return { sha, text: extractCvText(files) }
}

/** Read the tracked literal as data. Never execute a fallback module to validate it. */
async function verifyOfflineModule(output) {
  const source = (await readFile(output, 'utf8')).trim()

  if (!source.startsWith(exportPrefix) || !source.endsWith(';')) {
    throw new Error('Invalid offline CV module')
  }

  verifyKnowledge(JSON.parse(source.slice(exportPrefix.length, -1)))
}

export async function syncCvKnowledge(output = outputPath) {
  let release

  try {
    release = await publishedKnowledge()
  } catch (error) {
    if (!(error instanceof CvUnavailable)) {
      throw error
    }

    await verifyOfflineModule(output)
    console.warn(
      `WARNING: CV refresh unavailable (${error.message}). Retaining verified worker/modules/cv-text.ts unchanged. Knowledge may be stale.`
    )

    return null
  }

  const fileContents = `${exportPrefix}${JSON.stringify(release.text)};\n`
  const temporary = `${output}.${process.pid}.tmp`

  try {
    await writeFile(temporary, fileContents, 'utf8')
    await rename(temporary, output)
  } finally {
    await rm(temporary, { force: true })
  }

  return release.sha
}

if (import.meta.main) {
  try {
    const revision = await syncCvKnowledge()

    if (revision) {
      console.log(`Generated worker/modules/cv-text.ts from curriculum ${revision}.`)
    }
  } catch (error) {
    console.error(
      'CV sync failed. No knowledge written.',
      error instanceof SyntaxError ? 'Invalid CV revision or offline module data' : error.message
    )
    process.exitCode = 1
  }
}
