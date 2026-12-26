import { spawnSync } from 'node:child_process'
import process from 'node:process'

/**
 * Run the pinned CLI without an implicit install. Keep payloads and provider output out of errors.
 * @param {readonly string[]} args
 * @param {Pick<import('node:child_process').SpawnSyncOptions, 'env' | 'stdio' | 'input'> & { label?: string, timeoutMs?: number }} [options]
 */
export function runCf(args, options = {}) {
  const operation = args
    .slice(0, 2)
    .filter((part) => /^[a-z][a-z0-9-]*$/u.test(part))
    .join(' ')
  const label = options.label ?? ('cf ' + operation).trim()
  const timeoutMs = options.timeoutMs ?? (args[0] === 'dev' ? 0 : 120_000)
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...(options.env ?? process.env), npm_config_yes: 'false', CF_SEND_TELEMETRY: 'false', NO_COLOR: '1' }
  delete env.FORCE_COLOR

  const result = spawnSync('npx', ['cf', ...args], {
    encoding: 'utf8',
    env,
    maxBuffer: 64 * 1024 * 1024,
    timeout: timeoutMs,
    stdio: options.stdio ?? 'pipe',
    input: options.input,
  })

  const code = result.error && 'code' in result.error ? result.error.code : undefined

  if (code === 'ETIMEDOUT') {
    throw new Error(`${label} timed out after ${timeoutMs}ms`)
  }

  if (result.error) {
    throw new Error(`${label} failed to start (${code ?? 'unknown'})`)
  }

  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status ?? 'unknown'}`)
  }

  return result.stdout ?? ''
}
