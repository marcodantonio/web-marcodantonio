import { preflight } from './cloudflare-release.mjs'
import { d1Failed } from './d1-result.mjs'
import { spawnSync } from 'node:child_process'
import { hash } from 'node:crypto'
import { linkSync, lstatSync, mkdtempDisposableSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { parseArgs } from 'node:util'

/** @typedef {{name:string,id:string}} Database */
/** @typedef {{production:()=>Database, staging?:()=>Database}} Targets */
/** @typedef {{accountId:string,apiToken:string,databaseId:string,maxPolls?:number,pollIntervalMs?:number,timeoutMs?:number,fetchFile?:(url:string)=>Promise<Response>}} ExportOptions */

const timeoutMessage = 'D1 export did not finish in time'
const identifier = /^[A-Za-z0-9_-]{1,64}$/u

class ExportError extends Error {}

/** @param {ExportOptions} options @param {AbortSignal} signal */
async function poll(options, signal) {
  const { accountId, apiToken, databaseId, maxPolls = 600, pollIntervalMs = 1000 } = options
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/export`
  /** @type {string | undefined} */
  let bookmark

  for (let attempt = 0; attempt < maxPolls; attempt += 1) {
    if (attempt) {
      await delay(pollIntervalMs, undefined, { signal })
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      signal,
      redirect: 'error',
      headers: { Authorization: `Bearer ${apiToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ output_format: 'polling', current_bookmark: bookmark }),
    })
    const payload = await response.json().catch(() => null)
    const state = payload?.result

    if (
      !response.ok ||
      payload?.success !== true ||
      d1Failed(payload) ||
      d1Failed(state) ||
      d1Failed(state?.result) ||
      !['active', 'complete'].includes(state?.status)
    ) {
      throw new ExportError(`D1 export failed with HTTP ${response.status}`)
    }

    if (state.status === 'complete') {
      const address = state.result?.signed_url

      if (typeof address !== 'string' || !address.startsWith('https://') || /\s/u.test(address)) {
        throw new ExportError('D1 export download failed')
      }

      const url = new URL(address)

      if (url.protocol !== 'https:' || url.username || url.password) {
        throw new ExportError('D1 export download failed')
      }

      const file = options.fetchFile
        ? await options.fetchFile(url.href)
        : await fetch(url.href, { signal, redirect: 'error' })

      if (!file.ok || file.status !== 200 || file.redirected || file.headers.has('content-range')) {
        throw new ExportError(`D1 export download failed with HTTP ${file.status}`)
      }

      const bytes = await file.arrayBuffer()
      const length = file.headers.get('content-length')
      const encoding = file.headers.get('content-encoding')?.toLowerCase()

      // Fetch decodes compressed bodies but retains their wire length.
      if (
        length !== null &&
        (!encoding || encoding === 'identity') &&
        (!/^[0-9]+$/u.test(length) || Number(length) !== bytes.byteLength)
      ) {
        throw new ExportError('D1 export download failed')
      }

      const sql = new TextDecoder('utf-8', { fatal: true }).decode(bytes)

      if (!sql.trim() || sql.includes('\0')) {
        throw new ExportError('D1 export download failed')
      }

      return sql
    }

    if (
      state.at_bookmark !== undefined &&
      (typeof state.at_bookmark !== 'string' || !/^[!-~]+$/u.test(state.at_bookmark))
    ) {
      throw new ExportError('D1 export failed')
    }

    bookmark = state.at_bookmark
  }

  throw new ExportError(timeoutMessage)
}

/** Download a polling export without copying authorization to the signed request. @param {ExportOptions} options */
export async function downloadD1Export(options) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 600_000)
  /** @type {Promise<never>} */
  const deadline = new Promise((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(new ExportError(timeoutMessage)), { once: true })
  })

  try {
    return await Promise.race([poll(options, controller.signal), deadline])
  } catch (error) {
    throw error instanceof ExportError ? error : new ExportError('D1 export failed')
  } finally {
    clearTimeout(timer)
  }
}

/** @param {string} dir */
function assertOutsideRepository(dir) {
  for (let parent = dir; ; parent = dirname(parent)) {
    if (
      parent === resolve(import.meta.dirname, '../..') ||
      lstatSync(join(parent, '.git'), { throwIfNoEntry: false })
    ) {
      throw new Error('Invalid repository destination')
    }

    if (parent === dirname(parent)) {
      break
    }
  }
}

/** Pin the actual directory while the download and offline checks run. @param {string} dir */
export function guardPrivateDirectory(dir) {
  const info = lstatSync(dir)

  if (
    !info.isDirectory() ||
    info.uid !== process.getuid?.() ||
    (info.mode & 0o777) !== 0o700 ||
    realpathSync(dir) !== dir
  ) {
    throw new Error('Invalid private directory')
  }

  // A second private directory at the same path is still a different destination.
  function assertUnchanged() {
    const current = lstatSync(dir)

    if (
      current.dev !== info.dev ||
      current.ino !== info.ino ||
      current.mode !== info.mode ||
      current.uid !== info.uid ||
      realpathSync(dir) !== dir
    ) {
      throw new Error('Destination changed')
    }
  }

  return assertUnchanged
}

/** Require a private destination outside source repositories. @param {string} path */
export function privateDirectory(path) {
  const dir = resolve(path)
  const checkDirectory = guardPrivateDirectory(dir)
  assertOutsideRepository(dir)

  return {
    dir,
    assertUnchanged() {
      checkDirectory()
      assertOutsideRepository(dir)
    },
  }
}

/** @param {string} file @param {string} digest */
function verify(file, digest) {
  const result = spawnSync(
    process.execPath,
    [
      '--permission',
      '--allow-fs-read=' + join(import.meta.dirname, 'd1-sql-tokens.mjs'),
      '--allow-fs-read=' + resolve(import.meta.dirname, '../../migrations'),
      '--allow-fs-read=' + file,
      join(import.meta.dirname, 'd1-restore.mjs'),
      '--file',
      file,
      '--sha256',
      digest,
    ],
    { env: {}, stdio: 'ignore', timeout: 120_000, killSignal: 'SIGKILL' }
  )

  if (result.error || result.status !== 0) {
    throw new Error('D1 verification failed')
  }
}

/** Validate and publish without overwriting an existing file.
 * @param {string} destination @param {string} sql @param {() => void} assertUnchanged
 */
export function publishVerifiedExport(destination, sql, assertUnchanged) {
  assertUnchanged()
  const temporary = mkdtempDisposableSync(join(dirname(destination), '.d1-'))

  try {
    const file = join(temporary.path, 'export.sql')
    writeFileSync(file, sql, { flag: 'wx', mode: 0o600 })
    const before = lstatSync(file, { bigint: true })
    verify(file, hash('sha256', sql))
    assertUnchanged()
    const after = lstatSync(file, { bigint: true })

    if (
      !after.isFile() ||
      after.nlink !== 1n ||
      (after.mode & 0o777n) !== 0o600n ||
      before.dev !== after.dev ||
      before.ino !== after.ino ||
      before.ctimeNs !== after.ctimeNs ||
      before.size !== after.size ||
      realpathSync(file) !== file
    ) {
      throw new Error('D1 backup changed during verification')
    }

    linkSync(file, destination)
  } finally {
    temporary.remove()
  }
}

/** @param {string[]} args */
function parse(args) {
  const { values } = parseArgs({
    args,
    options: { target: { type: 'string', multiple: true }, 'out-dir': { type: 'string', multiple: true } },
  })
  const target = values.target?.[0]
  const path = values['out-dir']?.[0]

  if (
    values.target?.length !== 1 ||
    values['out-dir']?.length !== 1 ||
    !path?.trim() ||
    !isAbsolute(path) ||
    (target !== 'production' && target !== 'staging')
  ) {
    throw new Error('Invalid arguments')
  }

  return { target, path }
}

/** Publish a verified SQL file with an exclusive hard link. @param {Targets} targets @param {string[]} args @param {NodeJS.ProcessEnv} credentials */
export async function backup(targets, args, credentials = process.env) {
  try {
    const { target, path } = parse(args)
    const database = preflight(targets, target)
    const accountId = credentials.CLOUDFLARE_ACCOUNT_ID
    const apiToken = credentials.CLOUDFLARE_API_TOKEN

    if (!accountId || !identifier.test(accountId) || !apiToken?.trim()) {
      throw new Error('Invalid configuration')
    }

    const { dir, assertUnchanged } = privateDirectory(path)
    const destination = join(dir, `${database.name}-${target}-${Date.now()}.sql`)

    if (lstatSync(destination, { throwIfNoEntry: false })) {
      throw new Error('Destination exists')
    }

    const sql = await downloadD1Export({ accountId, apiToken, databaseId: database.id })
    publishVerifiedExport(destination, sql, assertUnchanged)

    return destination
  } catch {
    throw new Error('D1 backup failed.')
  }
}

/** Run the backup CLI without logging paths, SQL, tokens or download URLs. @param {Targets} targets */
export async function runBackup(targets) {
  try {
    await backup(targets, process.argv.slice(2))
    console.log('D1 backup verified and saved.')
  } catch {
    console.error('D1 backup failed. Check --target, --out-dir, credentials and migration compatibility.')
    process.exitCode = 1
  }
}
