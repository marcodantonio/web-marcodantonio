#!/usr/bin/env node
import { readdir, stat } from 'node:fs/promises'
import { join, win32 } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'

const defaultDirectory = '.cloudflare/output/v1/workers/default/assets/_astro'
const usage =
  'Usage: node scripts/ci/enforce-bundle-gate.mjs [--assets-dir <directory>] [--max-bytes <positive integer>]'

/** Accept each option once and keep raw CLI arguments out of error messages. */
function readOptions() {
  let values

  try {
    values = parseArgs({
      options: {
        'assets-dir': { type: 'string', multiple: true, default: [defaultDirectory] },
        'max-bytes': { type: 'string', multiple: true, default: ['500000'] },
      },
    }).values
  } catch {
    return null
  }

  const [directory] = values['assets-dir']
  const [limit] = values['max-bytes']
  const maxBytes = Number(limit)

  if (values['assets-dir'].length !== 1 || !directory.trim() || values['max-bytes'].length !== 1) {
    return null
  }

  if (!/^[1-9]\d*$/.test(limit) || !Number.isSafeInteger(maxBytes)) {
    return null
  }

  return { directory, maxBytes }
}

/** @param {unknown} error */
function fileError(error) {
  return error instanceof Error && 'code' in error ? error.code : 'unknown'
}

/**
 * Report the whole asset tree but enforce the limit on each uncompressed JS file.
 * @param {{ directory: string, maxBytes: number }} options
 */
async function checkBundle({ directory, maxBytes }) {
  const assets = []
  let totalBytes = 0
  let entries

  try {
    entries = await readdir(directory, { recursive: true, withFileTypes: true })
  } catch (error) {
    return `Cannot read assets directory (${fileError(error)}). Check the build output and --assets-dir.`
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      continue
    }

    const name = win32.basename(entry.name)
    let file

    try {
      file = await stat(join(entry.parentPath, entry.name))
    } catch (error) {
      return `Cannot inspect asset ${name} (${fileError(error)}).`
    }

    if (!file.isFile()) {
      return `Expected a regular asset file for ${name}.`
    }

    totalBytes += file.size

    if (entry.name.endsWith('.js')) {
      assets.push({ name, bytes: file.size })
    }
  }

  assets.sort((left, right) => right.bytes - left.bytes)
  const [largest] = assets

  if (!largest) {
    return 'No client JavaScript assets found after build.'
  }

  console.log(
    [
      `Total asset bytes: ${totalBytes}`,
      `Largest JS bytes: ${largest.bytes}`,
      `Largest JS file: ${largest.name}`,
      `Threshold bytes: ${maxBytes}`,
      'Top 10 JS assets (bytes filename):',
      ...assets.slice(0, 10).map(({ bytes, name }) => `${bytes} ${name}`),
    ].join('\n')
  )

  if (largest.bytes > maxBytes) {
    return `${largest.name} is ${largest.bytes} bytes and exceeds the limit of ${maxBytes} bytes.`
  }

  console.log(`Bundle gate passed: ${assets.length} client JS assets, largest ${largest.bytes} bytes.`)
}

const options = readOptions()
const failure = options ? await checkBundle(options) : usage

if (failure) {
  console.error(`Bundle gate failed. ${failure}`)
  process.exitCode = 1
}
