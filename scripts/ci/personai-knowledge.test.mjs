import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { extractCvText, normalizeCvText, syncCvKnowledge } from '../sync-personai-knowledge.mjs'

const prefix =
  '/** Professional CV text for PersonAI, generated from the published English curriculum. */\nexport const generatedCvText = '
const savedModule = (text) => prefix + JSON.stringify(text) + ';\n'

const sources = {
  meta: String.raw`\newcommand{\CVHeadline}{Engineer · \CVAge{} years old}
\newcommand{\CVTopSummary}{Builds "devices" | +1 (202) 555-0142}
\newcommand{\CVSidebarProfileText}{Unused profile}`,
  labels: String.raw`\newcommand{\LabelWorkExperience}{Work Experience}
\newcommand{\LabelEducation}{Education}
\newcommand{\LabelProjectsFull}{Personal Projects and Infrastructure}
\newcommand{\LabelActivitiesFull}{Competitive Sport}`,
  experience: String.raw`\ExperienceItem{Studio}{Developer}{2020--2023}{Unused summary}{Rust}{
  \item Built tools.
  \item Reviewed changes.
}

\ExperienceItem{Lab}{Lead}{2024}{Unused summary}{Go}{\item Managed releases.}`,
  education: String.raw`\EducationItem{Degree}{Università}{2019}{\emph{Research} in \textbf{robotics}.}`,
  projects: String.raw`\ProjectItem{Clock}{Hardware}{A precise clock.}{Unused description}`,
  activities: String.raw`\ActivityItem{Sport}{\textbf{Team} captain.}{Unused role}`,
  'other-info': String.raw`\InfoLine{Soft skills}{Teamwork}
\vspace{2pt}
\InfoLine{Languages}{English}`,
  legal: String.raw`\LegalNote{Public notice.}`,
}

test('the offline CV keeps only the professional headline and summary before the work section', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Unexpected request during offline build')
  })
  const pdf = await readFile(new URL('../../public/MarcoDAntonioCV.pdf', import.meta.url))
  const source = await readFile(new URL('../../worker/modules/cv-text.ts', import.meta.url), 'utf8')
  assert.ok(source.startsWith(prefix) && source.endsWith(';\n'))
  const text = JSON.parse(source.slice(prefix.length, -2))
  assert.ok(pdf.length > 0)
  assert.equal(source, savedModule(text))
  assert.equal(normalizeCvText(text), text)
  assert.ok(/^[^\n|]+\n[^\n|]+\n\nWork Experience\n/u.test(text))
  assert.ok(!/@|https?:\/\/|www\.|(?:github|linkedin)\.|\d+ years old|\+\d[\d .()-]{7,}\d/iu.test(text))
  assert.equal(request.mock.callCount(), 0)
})

test('only fields printed by the English single-column CV enter the knowledge', () => {
  const text = extractCvText(sources)
  assert.equal(
    text,
    `Engineer
Builds "devices"

Work Experience
Studio | Developer | 2020-2023
- Built tools.
- Reviewed changes.
Stack: Rust

Lab | Lead | 2024
- Managed releases.
Stack: Go

Education
Degree | Università | 2019
Research in robotics.

Personal Projects and Infrastructure
Clock | Hardware
A precise clock.

Competitive Sport
Sport
Team captain.

Soft skills: Teamwork
Languages: English

Public notice.`
  )
})

test('unsupported macros, truncated entries and missing or fully redacted fields fail closed', () => {
  for (const change of [
    { meta: '' },
    { extra: 'unexpected source' },
    { projects: undefined },
    { labels: String.raw`\newcommand{\LabelEducation}{Studies}` },
    { labels: sources.labels.replace('Work Experience', 'Changed section') },
    { labels: sources.labels + String.raw`\newcommand{\LabelEducation}{Education}` },
    { education: sources.education + String.raw`\EducationItem{unfinished}` },
    { projects: sources.projects + String.raw`\input{other}` },
    { activities: sources.activities.replace('captain', String.raw`\unknown`) },
    { 'other-info': sources['other-info'].replace('English', '+1 (202) 555-0142') },
    { 'other-info': String.raw`\InfoLine{Soft skills}{Teamwork}` },
    { experience: sources.experience.replaceAll('\\item', '') },
    { legal: '<html>Unavailable</html>' },
  ]) {
    assert.throws(() => extractCvText({ ...sources, ...change }), /CV/u)
  }
})

async function temporaryOutput(t) {
  const dir = await mkdtemp(join(tmpdir(), 'personai-'))
  t.after(() => rm(dir, { recursive: true, force: true }))

  return join(dir, 'cv-text.ts')
}

test('contact details are rejected in new knowledge and cannot authorize an offline fallback', async (t) => {
  const output = await temporaryOutput(t)
  const text = extractCvText(sources)
  t.mock.method(globalThis, 'fetch', () => new Response(null, { status: 503 }))

  for (const contact of [
    'contact@example.invalid',
    'https://example.invalid/profile',
    'github.com/example',
    'linkedin.com/in/example',
    'example.it',
    'tel:5550142',
    '(202) 555-0142',
    '2025550142',
  ]) {
    const meta = sources.meta.replace('Builds', contact + ' Builds')
    assert.throws(() => extractCvText({ ...sources, meta }), /CV/u)
    const previous = savedModule(text.replace('Team captain.', contact))
    await writeFile(output, previous)
    await assert.rejects(syncCvKnowledge(output), /CV/u)
    assert.ok((await readFile(output, 'utf8')) === previous)
  }
})

test('years, full dates and date ranges survive fresh and offline validation unchanged', async (t) => {
  const output = await temporaryOutput(t)
  const dates = '2017-2019 2020-2023, 2024-06-01 - 2025-03-31, 01.06.2024 - 31.03.2025, 03/2024 - 06/2025'
  const education = sources.education.replace('2019', dates)
  const text = extractCvText({ ...sources, education })
  assert.ok(text.includes(dates))
  const saved = savedModule(text)
  await writeFile(output, saved)
  t.mock.method(globalThis, 'fetch', () => new Response(null, { status: 503 }))
  t.mock.method(console, 'warn', () => {})
  assert.equal(await syncCvKnowledge(output), null)
  assert.equal(await readFile(output, 'utf8'), saved)
})

function publishedCv(sha, input) {
  const files = new Map(
    Object.entries(input).map(([name, text]) => [
      `https://raw.githubusercontent.com/marcodantonio/curriculum/${sha}/content/lang/en/${name}.tex`,
      text,
    ])
  )

  return (url, options) => {
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')

    if (new URL(url).hostname === 'api.github.com') {
      const { pathname, searchParams } = new URL(url)
      assert.equal(pathname, '/repos/marcodantonio/curriculum/commits')
      assert.equal(searchParams.get('sha'), 'main')
      assert.equal(searchParams.get('path'), 'dist/single-column/cv-en.pdf')
      assert.equal(searchParams.get('per_page'), '1')

      return Response.json([{ sha }])
    }

    assert.ok(files.has(url))

    const body = files.get(url)

    return body instanceof Response ? body : new Response(body)
  }
}

test('each sync reads all English modules at the latest published PDF revision', async (t) => {
  const output = await temporaryOutput(t)
  const request = t.mock.method(globalThis, 'fetch', publishedCv('a'.repeat(40), sources))
  await syncCvKnowledge(output)
  assert.equal(request.mock.callCount(), Object.keys(sources).length + 1)
  const updated = { ...sources, projects: sources.projects.replace('precise', 'portable') }
  request.mock.mockImplementation(publishedCv('b'.repeat(40), updated))
  await syncCvKnowledge(output)
  assert.equal(await readFile(output, 'utf8'), savedModule(extractCvText(updated)))
})

test('only transient outages retain the verified checked-in module, with a warning and no rewrite', async (t) => {
  const output = await temporaryOutput(t)
  const saved = await readFile(new URL('../../worker/modules/cv-text.ts', import.meta.url), 'utf8')
  await writeFile(output, saved)
  const before = await stat(output, { bigint: true })
  const warning = t.mock.method(console, 'warn', () => {})
  const request = t.mock.method(globalThis, 'fetch', () => {
    throw new TypeError('fetch failed', { cause: { code: 'ENETUNREACH' } })
  })
  assert.equal(await syncCvKnowledge(output), null)
  request.mock.mockImplementation(() => {
    throw new DOMException('timeout', 'TimeoutError')
  })
  assert.equal(await syncCvKnowledge(output), null)

  for (const response of [
    new Response(null, { status: 429 }),
    new Response(null, { status: 403, headers: { 'x-ratelimit-remaining': '0' } }),
    new Response(null, { status: 403, headers: { 'retry-after': '60' } }),
    new Response(null, { status: 503 }),
  ]) {
    request.mock.mockImplementation(() => response)
    assert.equal(await syncCvKnowledge(output), null)
  }

  request.mock.mockImplementation(
    publishedCv('b'.repeat(40), { ...sources, legal: new Response(null, { status: 500 }) })
  )
  assert.equal(await syncCvKnowledge(output), null)
  assert.equal(warning.mock.callCount(), 7)

  for (const call of warning.mock.calls) {
    assert.match(call.arguments.join(' '), /warning.*cv-text\.ts.*unchanged.*stale/iu)
  }

  assert.ok((await readFile(output, 'utf8')) === saved)
  const after = await stat(output, { bigint: true })
  assert.equal(after.ino, before.ino)
  assert.equal(after.mtimeNs, before.mtimeNs)
})

test('an outage cannot use a missing, empty, unsafe or incomplete knowledge module', async (t) => {
  const output = await temporaryOutput(t)
  t.mock.method(globalThis, 'fetch', () => new Response(null, { status: 503 }))
  await assert.rejects(syncCvKnowledge(output))
  const text = extractCvText(sources)

  for (const previous of [
    '',
    savedModule(''),
    savedModule('partial'),
    savedModule(text) + 'throw new Error();',
    savedModule('Extra header\n' + text),
    savedModule(text.replace('Engineer', 'Engineer · 30 years old')),
    savedModule(text.replace('Education', '')),
    savedModule(text + ' +1 (202) 555-0142'),
  ]) {
    await writeFile(output, previous)
    await assert.rejects(syncCvKnowledge(output))
    assert.equal(await readFile(output, 'utf8'), previous)
  }
})

test('invalid upstream data and permanent errors fail even with a valid offline module', async (t) => {
  const output = await temporaryOutput(t)
  const previous = savedModule(extractCvText(sources))
  await writeFile(output, previous)
  const request = t.mock.method(globalThis, 'fetch', () => new Response('malformed'))
  await assert.rejects(syncCvKnowledge(output), SyntaxError)
  request.mock.mockImplementation(() => Response.json([{ sha: 'main' }]))
  await assert.rejects(syncCvKnowledge(output), /revision/u)

  for (const projects of ['', 'bad', new Response(null, { status: 403 }), new Response(null, { status: 404 })]) {
    request.mock.mockImplementation(publishedCv('b'.repeat(40), { ...sources, projects }))
    await assert.rejects(syncCvKnowledge(output), /CV/u)
  }

  for (const projects of ['bad', new Response(null, { status: 404 })]) {
    const mixed = { ...sources, projects, meta: new Response(null, { status: 503 }) }
    request.mock.mockImplementation(publishedCv('b'.repeat(40), mixed))
    await assert.rejects(syncCvKnowledge(output), /CV/u)
  }

  assert.equal(await readFile(output, 'utf8'), previous)
})

test('normalization keeps accented words and paragraphs but removes contact numbers and page markers', () => {
  const text = 'Profilo  | +1 (202) 555-0142\r\n-- 1 of 2 --\r\n\r\n\r\nUniversità   e ricerca \r\n-- 2 of 2 --'
  assert.equal(normalizeCvText(text), 'Profilo\n\nUniversità e ricerca')
})

test('the chat keeps accents and technical terms when normalizing quotation marks', () => {
  assert.equal(normalizeCvText('Università\u2019s \u201cprogrammer\u201d'), 'Università\'s "programmer"')
})

test('an empty or fully redacted extraction cannot replace the saved knowledge', () => {
  for (const text of ['', ' \r\n ', '-- 1 of 1 --', '+1 (202) 555-0142\n-- 1 of 1 --']) {
    assert.throws(() => normalizeCvText(text), /no usable text/u)
  }
})
