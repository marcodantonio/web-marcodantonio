import process from 'node:process'
import { parseArgs } from 'node:util'

/** @param {string[]} [args] */
export function developmentPort(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: { port: { type: 'string' } } })
  const port = values.port

  if (port === undefined) {
    return undefined
  }

  if (tokens.length !== 1 || !/^[1-9][0-9]{0,4}$/u.test(port) || Number(port) > 65535) {
    throw new Error('Invalid development server port')
  }

  return Number(port)
}

/**
 * Validate all options before migrations, provisioning or deploy.
 * @param {string[]} args
 * @param {boolean} staged
 * @param {NodeJS.ProcessEnv} [env]
 */
export function releaseOptions(args, staged, env = process.env) {
  const { values, tokens } = parseArgs({
    args,
    tokens: true,
    options: {
      target: { type: 'string' },
      'stripe-import-tree': { type: 'string' },
      'dry-run': { type: 'boolean' },
    },
  })
  const names = tokens.filter((token) => token.kind === 'option').map((token) => token.name)

  if (new Set(names).size !== names.length) {
    throw new Error('Duplicate deployment option.')
  }

  const keys = Object.keys(env)

  if (keys.some((key) => /^npm_config_(?:target|stripe_import_tree)$/iu.test(key))) {
    throw new Error('Pass all deployment options after the npm separator.')
  }

  const npmFlags = keys.filter((key) => /^npm_config_dry_?run$/iu.test(key))

  if (npmFlags.some((key) => key.toLowerCase() !== 'npm_config_dry_run' || env[key] !== 'true')) {
    throw new Error('Invalid npm dry-run option. Use npm run deploy -- --dry-run.')
  }

  const dryRun = Boolean(values['dry-run'] || npmFlags.length)

  if (staged && dryRun) {
    throw new Error('This deploy command does not support --dry-run.')
  }

  const target = values.target ?? (staged ? undefined : 'production')
  const stripeImportTree = values['stripe-import-tree']

  if (target !== 'production' && !(staged && target === 'staging')) {
    throw new Error('Invalid or missing deployment target.')
  }

  if (stripeImportTree !== undefined && (!staged || target !== 'production' || !stripeImportTree)) {
    throw new Error('Invalid Stripe import target.')
  }

  return { target, dryRun, stripeImportTree }
}
