import process from 'node:process'
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, relative, resolve } from 'node:path'
import { nativeCompiler, testProjects } from './web-checks.mjs'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

function listTestSources(directory) {
  const sources = []

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name)

    if (entry.isDirectory()) {
      sources.push(...listTestSources(path))
      continue
    }

    if ((path.endsWith('.ts') || path.endsWith('.tsx')) && !path.endsWith('.d.ts')) {
      sources.push(path)
    }
  }

  return sources
}

function listIncludedSources(project) {
  const output = execFileSync(process.execPath, [nativeCompiler, '--listFilesOnly', '-p', project], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => resolve(repositoryRoot, line))
}

const expected = listTestSources(resolve(repositoryRoot, 'tests'))
const included = new Set(testProjects.flatMap(listIncludedSources))
const missing = expected
  .filter((path) => !included.has(path))
  .map((path) => relative(repositoryRoot, path).replaceAll('\\', '/'))
  .sort()

if (missing.length > 0) {
  console.error(`Test typecheck coverage is incomplete: ${missing.length} source files are not included.`)

  for (const path of missing) {
    console.error(`- ${path}`)
  }

  process.exit(1)
}

console.log(`Test typecheck coverage is complete: ${expected.length} TypeScript test sources included.`)
