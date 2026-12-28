import { lstatSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'
import { parseArgs } from 'node:util'
import { privateDirectory } from './d1-backup.mjs'

/** @typedef {{name:string}} Database */
/** @typedef {{production:()=>Database, staging?:()=>Database}} BackupTargets */

/** Preview retention by default. Only this site's private exports are eligible.
 * @param {BackupTargets} bindings
 * @param {string[]} args
 */
export function prune(bindings, args) {
  const { values, tokens } = parseArgs({
    args,
    tokens: true,
    options: {
      'out-dir': { type: 'string' },
      target: { type: 'string' },
      days: { type: 'string' },
      apply: { type: 'boolean' },
      confirm: { type: 'string' },
    },
  })
  const names = tokens.filter((t) => t.kind === 'option').map((t) => t.name)
  const target = values.target
  const path = values['out-dir']
  const days = Number(values.days)

  if (
    new Set(names).size !== names.length ||
    !path ||
    !Number.isInteger(days) ||
    days < 1 ||
    days > 3650 ||
    (target !== 'production' && target !== 'staging')
  ) {
    throw new Error('Invalid retention arguments')
  }

  const name = bindings[target]?.().name

  if (!name || !/^[A-Za-z0-9_-]+$/u.test(name) || (values.apply && values.confirm !== 'PRUNE_LOCAL_BACKUPS')) {
    throw new Error('Check the target and explicit confirmation')
  }

  const { dir, assertUnchanged } = privateDirectory(path)
  const prefix = name + '-' + target + '-'
  const cutoff = Date.now() - days * 86400000
  const files = []

  for (const entry of readdirSync(dir)) {
    if (!entry.startsWith(prefix) || !/^[0-9]{13}\.sql$/u.test(entry.slice(prefix.length))) {
      continue
    }

    const file = join(dir, entry)
    const stat = lstatSync(file)
    const created = Number(entry.slice(prefix.length, -4))

    if (
      stat.isFile() &&
      stat.nlink === 1 &&
      stat.uid === process.getuid?.() &&
      (stat.mode & 0o777) === 0o600 &&
      stat.size > 0 &&
      created <= Date.now()
    ) {
      files.push({ file, stat, created })
    }
  }

  const expired = files
    .sort((a, b) => b.created - a.created)
    .slice(1)
    .filter((f) => f.created < cutoff && f.stat.mtimeMs < cutoff)
  let removed = 0

  if (values.apply) {
    for (const { file, stat } of expired) {
      assertUnchanged()
      const current = lstatSync(file)

      if (
        current.ino !== stat.ino ||
        current.dev !== stat.dev ||
        current.ctimeMs !== stat.ctimeMs ||
        !current.isFile()
      ) {
        throw new Error('Backup changed during retention')
      }

      unlinkSync(file)
      removed += 1
    }
  }

  return { eligible: expired.length, removed }
}

if (import.meta.main) {
  try {
    const { targets } = await import('./d1-bindings.mjs')
    console.log(JSON.stringify(prune(targets, process.argv.slice(2))))
  } catch {
    console.error('D1 retention failed. Check --target, --out-dir, --days and confirmation.')
    process.exitCode = 1
  }
}
